import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json"}});
const clean=(v:unknown,max=200)=>typeof v==="string"?v.trim().slice(0,max):"";
const SITE="https://www.sbmarketing.fr";
const FROM="SB Marketing <admin@partners.sbmarketing.fr>";

async function getClient(admin:SupabaseClient,id:string){
  const {data:profile,error}=await admin.from("butcher_profiles").select("id,business_name,contact_name").eq("id",id).maybeSingle();
  if(error||!profile)throw error||new Error("Commerce introuvable");
  const {data,error:userError}=await admin.auth.admin.getUserById(id);
  if(userError||!data.user?.email)throw userError||new Error("Compte introuvable");
  return {...profile,email:data.user.email};
}
async function magic(admin:SupabaseClient,email:string){
  const {data,error}=await admin.auth.admin.generateLink({type:"magiclink",email,options:{redirectTo:`${SITE}/loyalty/dashboard/`}});
  if(error||!data.properties?.hashed_token)throw error||new Error("Lien de connexion impossible");
  return data.properties;
}
// The dashboard exchanges the one-time token itself, so no Supabase redirect address is involved.
const accessUrl=(token:string)=>`${SITE}/loyalty/dashboard/#access=${encodeURIComponent(token)}`;
async function emailAccess(to:string,business:string,contact:string,url:string,welcome=false){
  const key=Deno.env.get("RESEND_API_KEY");if(!key)throw new Error("RESEND_API_KEY non configurée");
  const subject=welcome?`Votre carte de fidélité digitale ${business} est prête`:`Votre accès fidélité digitale — ${business}`;
  const html=`<!doctype html><html><body style="margin:0;background:#f3f5f1;font-family:Arial,sans-serif;color:#07110d"><table width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:36px 16px"><table width="600" align="center" style="max-width:600px;background:#fff;border-radius:20px;overflow:hidden"><tr><td style="padding:26px 32px;background:#07110d;color:#fff;font-size:22px;font-weight:bold">SB <span style="color:#8dfb79">Marketing</span></td></tr><tr><td style="padding:36px 32px"><p>Bonjour ${contact||business},</p><h1 style="font-size:30px;line-height:1.1">${welcome?"Votre espace fidélité est prêt":"Votre lien d’accès sécurisé"}</h1><p style="line-height:1.7;color:#526058">Configurez votre carte digitale, suivez vos clients, leurs visites et les récompenses depuis un tableau de bord simple.</p><p style="margin:30px 0"><a href="${url}" style="display:inline-block;padding:16px 22px;border-radius:10px;background:#8dfb79;color:#07110d;text-decoration:none;font-weight:bold">Accéder à mon tableau de bord</a></p><p style="font-size:12px;color:#7a837e">Ce lien est personnel. Si vous n’avez pas demandé cet accès, ignorez cet e-mail.</p></td></tr></table></td></tr></table></body></html>`;
  const r=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:`Bearer ${key}`,"Content-Type":"application/json"},body:JSON.stringify({from:FROM,to:[to],reply_to:["contact@sbmarketing.fr"],subject,html})});
  const out=await r.json().catch(()=>({}));if(!r.ok)throw new Error(out.message||`Envoi impossible (${r.status})`);return out;
}
Deno.serve(async(req)=>{if(req.method==="OPTIONS")return new Response("ok",{headers:cors});if(req.method!=="POST")return json({error:"Méthode non autorisée"},405);
  try{
    const url=Deno.env.get("SUPABASE_URL")!,auth=req.headers.get("Authorization")||"";
    const caller=createClient(url,Deno.env.get("SUPABASE_ANON_KEY")!,{global:{headers:{Authorization:auth}}});
    const [{data:who},{data:isAdmin}]=await Promise.all([caller.auth.getUser(),caller.rpc("is_platform_admin")]);
    if(!who.user||isAdmin!==true)return json({error:"Accès refusé"},403);
    const admin=createClient(url,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false}}),body=await req.json().catch(()=>({}));
    if(body.action==="create_client"){
      const email=clean(body.email,254).toLowerCase(),business=clean(body.business_name,120),city=clean(body.city,100),contact=clean(body.contact_name,120);
      if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))return json({error:"Adresse e-mail invalide"},400);
      if(business.length<2||contact.length<2||city.length<2)return json({error:"Nom du commerce, contact et ville requis"},400);
      const {data:created,error}=await admin.auth.admin.createUser({email,email_confirm:true,user_metadata:{business_name:business,category:"Boucherie traditionnelle",city,created_by_admin:true}});
      let id=created?.user?.id,reused=false;
      if(error){
        if(!/already/i.test(error.message))return json({error:error.message},400);
        // Same e-mail as an SB Localy business account: reuse it, so one login opens both spaces.
        const {data:lx}=await admin.from("localy_listings").select("owner_id").eq("account_email",email).maybeSingle();
        const {data:has}=lx?await admin.from("butcher_profiles").select("id").eq("id",lx.owner_id).maybeSingle():{data:null};
        if(!lx||has)return json({error:"Un compte existe déjà avec cet e-mail"},400);
        id=lx.owner_id;reused=true;
      }
      const {error:profileError}=await admin.from("butcher_profiles").upsert({id,business_name:business,contact_name:contact,city,phone:clean(body.phone,40)||null,address:clean(body.address,200)||null,postal_code:clean(body.postal_code,12)||null,category:"Boucherie traditionnelle"},{onConflict:"id"});
      if(profileError){if(!reused)await admin.auth.admin.deleteUser(id!);throw profileError}
      if(body.send_email!==false){const p=await magic(admin,email),verify=accessUrl(p.hashed_token);await emailAccess(email,business,contact,verify,true)}
      return json({ok:true,id,reused});
    }
    if(body.action==="send_access"||body.action==="open_dashboard"){
      const client=await getClient(admin,clean(body.client_id,50)),p=await magic(admin,client.email);
      if(body.action==="send_access"){const verify=accessUrl(p.hashed_token);await emailAccess(client.email,client.business_name,client.contact_name||"",verify);return json({ok:true})}
      return json({ok:true,hashed_token:p.hashed_token});
    }
    return json({error:"Action inconnue"},400);
  }catch(error){return json({error:error instanceof Error?error.message:"Erreur serveur"},500)}
});
