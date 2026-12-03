import { createClient } from "npm:@supabase/supabase-js@2";
import { importPKCS8, SignJWT } from "npm:jose@5";

const SITE="https://butcher.sbmarketing.fr";
const cors={"Access-Control-Allow-Origin":SITE,"Access-Control-Allow-Headers":"authorization,apikey,content-type","Access-Control-Allow-Methods":"POST,OPTIONS"};
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const safe=(v:string)=>v.replace(/[^A-Za-z0-9._-]/g,"_");
async function googleContext(raw:string){const credentials=JSON.parse(raw),key=await importPKCS8(credentials.private_key,"RS256");return{credentials,key};}
async function googleAccessToken(credentials:any,key:CryptoKey){const assertion=await new SignJWT({scope:"https://www.googleapis.com/auth/wallet_object.issuer"}).setProtectedHeader({alg:"RS256",typ:"JWT"}).setIssuer(credentials.client_email).setAudience("https://oauth2.googleapis.com/token").setIssuedAt().setExpirationTime("1h").sign(key);const r=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion})});const b=await r.json();if(!r.ok)throw new Error(b.error_description||b.error||"google_auth_failed");return b.access_token as string;}

Deno.serve(async(req)=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
  if(req.method!=="POST")return reply({error:"method_not_allowed"},405);
  const body=await req.json().catch(()=>({}));
  const googleRaw=Deno.env.get("GOOGLE_WALLET_SERVICE_ACCOUNT_JSON")||"";
  const issuerId=Deno.env.get("GOOGLE_WALLET_ISSUER_ID")||"";
  const appleEndpoint=Deno.env.get("APPLE_WALLET_PASS_ENDPOINT")||"";
  if(body.action==="status")return reply({google:Boolean(googleRaw&&issuerId),apple:Boolean(appleEndpoint)});
  const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false}});
  if(body.action==="sync"){
    if(!googleRaw||!issuerId)return reply({ok:true,synced:0});
    try{const {credentials,key}=await googleContext(googleRaw),access=await googleAccessToken(credentials,key);const {data:passes}=await db.from("loyalty_wallet_passes").select("id,membership_id,external_id").eq("provider","google").eq("status","active").limit(100);let synced=0;
      for(const pass of passes||[]){const {data:m}=await db.from("loyalty_memberships").select("points_balance,establishment_id").eq("id",pass.membership_id).maybeSingle();if(!m)continue;const {data:p}=await db.from("loyalty_programs").select("id").eq("establishment_id",m.establishment_id).maybeSingle();if(!p)continue;const {data:v}=await db.from("loyalty_program_versions").select("points_required,reward_description").eq("program_id",p.id).order("version_number",{ascending:false}).limit(1).single();const rr=await fetch(`https://walletobjects.googleapis.com/walletobjects/v1/loyaltyObject/${encodeURIComponent(pass.external_id)}`,{method:"PATCH",headers:{Authorization:`Bearer ${access}`,"Content-Type":"application/json"},body:JSON.stringify({loyaltyPoints:{label:"Points",balance:{int:Number(m.points_balance||0)}},textModulesData:[{id:"reward",header:"Votre récompense",body:v.reward_description},{id:"progress",header:"Progression",body:`${m.points_balance} / ${v.points_required} points`}]})});if(rr.ok){synced++;await db.from("loyalty_wallet_passes").update({last_synced_at:new Date().toISOString(),sync_error:null}).eq("id",pass.id)}else if(rr.status!==404){await db.from("loyalty_wallet_passes").update({sync_error:(await rr.text()).slice(0,500)}).eq("id",pass.id)}}return reply({ok:true,synced});
    }catch(error){return reply({error:"wallet_sync_failed",detail:String(error instanceof Error?error.message:error)},500);}
  }
  const publicToken=String(body.public_token||"").trim(),memberToken=String(body.member_token||"").trim();
  if(!/^[a-f0-9]{48}$/.test(publicToken)||!/^[a-f0-9]{48}$/.test(memberToken))return reply({error:"invalid_card"},400);
  const {data:program}=await db.from("loyalty_programs").select("id,establishment_id,public_token,status").eq("public_token",publicToken).in("status",["active","suspended"]).maybeSingle();
  if(!program)return reply({error:"card_unavailable"},404);
  const [{data:member},{data:shop},{data:version}]=await Promise.all([
    db.from("loyalty_memberships").select("id,first_name,last_name,points_balance,status,member_token").eq("establishment_id",program.establishment_id).eq("member_token",memberToken).eq("status","active").maybeSingle(),
    db.from("butcher_profiles").select("business_name,city,logo_url,image_url").eq("id",program.establishment_id).single(),
    db.from("loyalty_program_versions").select("points_required,reward_description,terms").eq("program_id",program.id).order("version_number",{ascending:false}).limit(1).single()
  ]);
  if(!member||!shop||!version)return reply({error:"card_unavailable"},404);
  const cardUrl=`${SITE}/fidelite/${publicToken}?m=${memberToken}`;
  if(body.action==="apple"){
    if(!appleEndpoint)return reply({error:"apple_wallet_not_configured"},503);
    const join=appleEndpoint.includes("?")?"&":"?";
    return reply({url:`${appleEndpoint}${join}public_token=${encodeURIComponent(publicToken)}&member_token=${encodeURIComponent(memberToken)}`});
  }
  if(body.action!=="google")return reply({error:"invalid_action"},400);
  if(!googleRaw||!issuerId)return reply({error:"google_wallet_not_configured"},503);
  try{
    const {credentials,key}=await googleContext(googleRaw);
    const classId=`${issuerId}.butcher_${safe(program.establishment_id)}`,objectId=`${issuerId}.member_${safe(member.id)}`;
    const loyaltyClass={id:classId,issuerName:"Les Artisans Bouchers",programName:shop.business_name,reviewStatus:"UNDER_REVIEW",hexBackgroundColor:"#9f2030",multipleDevicesAndHoldersAllowedStatus:"ONE_USER_ALL_DEVICES",homepageUri:{uri:SITE,description:"Les Artisans Bouchers"}};
    const loyaltyObject={id:objectId,classId,state:"ACTIVE",accountId:member.id,accountName:[member.first_name,member.last_name].filter(Boolean).join(" "),loyaltyPoints:{label:"Points",balance:{int:Number(member.points_balance||0)}},barcode:{type:"QR_CODE",value:cardUrl,alternateText:"Carte de fidélité"},textModulesData:[{id:"reward",header:"Votre récompense",body:version.reward_description},{id:"progress",header:"Progression",body:`${member.points_balance} / ${version.points_required} points`} ]};
    const jwt=await new SignJWT({iss:credentials.client_email,aud:"google",typ:"savetowallet",origins:[SITE],payload:{loyaltyClasses:[loyaltyClass],loyaltyObjects:[loyaltyObject]}}).setProtectedHeader({alg:"RS256",typ:"JWT"}).setIssuedAt().sign(key);
    await db.from("loyalty_wallet_passes").upsert({membership_id:member.id,provider:"google",external_id:objectId,status:"active",updated_at:new Date().toISOString()},{onConflict:"membership_id,provider"});
    return reply({url:`https://pay.google.com/gp/v/save/${jwt}`});
  }catch(error){return reply({error:"wallet_generation_failed",detail:String(error instanceof Error?error.message:error)},500);}
});
