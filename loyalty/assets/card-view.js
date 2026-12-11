// The loyalty card as customers see it. Shared by the public card, the shop dashboard and the admin preview.
// Default look: the SB Marketing template (navy card, yellow stamps). Shops change stamps, reward, logo and colours.
window.LoyaltyCard=(function(){
  'use strict';
  function e(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  // Black or white text, whichever reads better on the shop's colour.
  function ink(hex){
    var l=[1,3,5].map(function(i){var c=parseInt(hex.substr(i,2),16)/255;return c<=.03928?c/12.92:Math.pow((c+.055)/1.055,2.4)});
    return .2126*l[0]+.7152*l[1]+.0722*l[2]>.179?'#07110d':'#ffffff';
  }
  function svg(p){return '<svg viewBox="0 0 24 24">'+p+'</svg>'}
  var ICONS={
    meat:'<path d="M14.5 4C19 4 21 7 20.5 10.5 20 14 16.5 17 12 17.5L8 18l-1.5 2.5a1.6 1.6 0 1 1-2.6-1.9L5.5 17C4 13 6 4 14.5 4Z"/><circle cx="14" cy="10" r="2.2"/>',
    drumstick:'<path d="M15.5 3.5a5 5 0 0 1 3.5 8.5c-2 2-4.6 2.3-6.4 1.3l-3.8 3.8a1.8 1.8 0 1 1-2.3 2.3 1.8 1.8 0 1 1-1.4-3.1 1.8 1.8 0 0 1 2.3-1L11.2 11.5c-1-1.8-.7-4.4 1.3-6.4a5 5 0 0 1 3-1.6Z"/>',
    knife:'<path d="M3 20 15.5 7.5l3 3L8 21H3v-1ZM15.5 7.5l2.5-4.5 3 3-4.5 2.5"/>',
    fish:'<path d="M3 12c3-4.5 7-6 10.5-6S19 8 21 12c-2 4-4 6-7.5 6S6 16.5 3 12Zm0 0-1.5-3.5M3 12l-1.5 3.5"/><circle cx="16.5" cy="11" r=".6"/>',
    bread:'<path d="M4 14.5C2.5 10 7 5 13 4.5s8.5 2.5 7.5 6.5c-.6 2.4-3 5-7 6.5S5 18.5 4 14.5ZM8 9l2 2.5M11.5 7.5l2 2.5M15 6.5l2 2.5"/>',
    croissant:'<path d="M4 15c1-5 4.5-9 8-9s7 4 8 9l-3.5 1-1-4-3.5-1.5L8.5 12l-1 4L4 15ZM12 6v4.5"/>',
    cake:'<path d="M4 21h16v-8H4v8ZM4 16.5c1.3 1 2.7 1 4 0s2.7-1 4 0 2.7 1 4 0 2.7-1 4 0M8 13V9.5M12 13V9.5M16 13V9.5M8 6.5v.01M12 6.5v.01M16 6.5v.01"/>',
    cupcake:'<path d="M6 12h12l-2 8.5H8L6 12ZM6 12a3 3 0 0 1 1.5-5.6A4.5 4.5 0 0 1 16.5 6 3 3 0 0 1 18 12M10 12l.8 8.5M14 12l-.8 8.5"/>',
    donut:'<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.8"/><path d="M7.5 8.5l.8.6M15 6.8l-.4.9M17 13.5l-.9-.2M9 16.5l.5-.8"/>',
    cookie:'<path d="M12 3a9 9 0 1 0 9 9 3 3 0 0 1-3.5-3 3 3 0 0 1-3-3A3 3 0 0 1 12 3Z"/><path d="M8.5 10.5v.01M11.5 15v.01M15.5 14.5v.01M8 15.5v.01"/>',
    icecream:'<path d="M8 11 12 21l4-10M7 11a5 5 0 1 1 10 0H7Z"/>',
    pizza:'<path d="M3.5 6.5C9 3 15 3 20.5 6.5L12 21 3.5 6.5ZM5 9c4.5-2.5 9.5-2.5 14 0"/><circle cx="10" cy="11.5" r="1"/><circle cx="14" cy="13" r="1"/><circle cx="12" cy="16.5" r=".8"/>',
    burger:'<path d="M4 10a8 8 0 0 1 16 0H4ZM3.5 13.5h17M5 17h14a1 1 0 0 1 0 0v.5A2.5 2.5 0 0 1 16.5 20h-9A2.5 2.5 0 0 1 5 17.5V17Z"/>',
    sandwich:'<path d="M3 15 12 6l9 9H3ZM3 15v2.5h18V15M7 12.5h10"/>',
    chef:'<path d="M7 14.5V20h10v-5.5a4 4 0 1 0-1.5-7.7 4 4 0 0 0-7 0A4 4 0 1 0 7 14.5ZM7 17h10"/>',
    cheese:'<path d="M3 18V11l11-6 7 6v7H3ZM3 11h18"/><circle cx="8" cy="14.5" r="1.2"/><circle cx="15" cy="15" r="1.6"/>',
    apple:'<path d="M12 7.5c-2-1.5-7-1.5-7 4.5 0 4 3 9 5.5 8.5.8-.2 1-.5 1.5-.5s.7.3 1.5.5C16 21 19 16 19 12c0-6-5-6-7-4.5ZM12 7.5c0-2 1-3.5 3-4.5"/>',
    carrot:'<path d="M14.5 9.5 4 20l-.5-.5L14 9M14.5 9.5c2-2 2-4 1-5.5M14.5 9.5c2 1 4 1 5.5-.5M9 15l-1.5-1.5M11.5 12.5 10 11"/><path d="M14 9 4 19.5c4-1 9-4 11-6.5 1-1.3.5-3-1-4Z"/>',
    leaf:'<path d="M5 19c0-9 5-14 15-14 0 10-5 15-14 15h-1Zm0 0 8-8"/>',
    wine:'<path d="M8 3h8l.5 5a4.5 4.5 0 0 1-9 0L8 3ZM12 12.5V20M8.5 20.5h7M7.8 7h8.4"/>',
    beer:'<path d="M6 8h10v12H6V8ZM16 10.5h2a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-2M6 8a2.5 2.5 0 0 1 2-4 3 3 0 0 1 5 0 2.5 2.5 0 0 1 3 4M9.5 11v6M12.5 11v6"/>',
    cocktail:'<path d="M4 4h16l-8 9-8-9ZM12 13v7M8 20.5h8M15 4l2.5-2"/>',
    tea:'<path d="M4 10h13v3a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6v-3ZM17 11.5h1a2.5 2.5 0 0 1 0 5h-2M8 3c-1 1.2 1 2 0 3.5M12 3c-1 1.2 1 2 0 3.5"/>',
    basket:'<path d="M3 10h18l-2 10H5L3 10ZM7 10l4-6M17 10l-4-6M9 13.5v3.5M15 13.5v3.5"/>',
    comb:'<path d="M4 9h16v3H4V9ZM6 12v6M9 12v6M12 12v6M15 12v6M18 12v6"/>',
    razor:'<path d="M4 4h9v5H4V4ZM8.5 9v11M6.5 20.5h4M13 6.5h3"/>',
    mustache:'<path d="M12 11c-1.5-2.5-5-3-6.5-1S3.5 14 2 13c1 3.5 5.5 3.5 8 1.5L12 13l2 1.5c2.5 2 7 2 8-1.5-1.5 1-2-1-3.5-3S13.5 8.5 12 11Z"/>',
    lipstick:'<path d="M8 21h8v-8H8v8ZM9.5 13V8.5L14.5 5v8M8 16.5h8"/>',
    nail:'<path d="M7 12h10v8.5H7V12ZM9.5 12V8.5h5V12M12 8.5V3"/><path d="M10.5 3h3"/>',
    brush:'<path d="M14 3l7 7-6 3-4-4 3-6ZM11 9 4.5 15.5a2.5 2.5 0 0 0 0 3.5l.5.5a2.5 2.5 0 0 0 3.5 0L15 13"/>',
    eye:'<path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.8"/><path d="M5 7.5 3.5 5.5M9 6 8.3 3.6M15 6l.7-2.4M19 7.5l1.5-2"/>',
    mirror:'<ellipse cx="12" cy="9.5" rx="6" ry="6.5"/><path d="M12 16v5M8.5 21h7M9.5 7.5a3 3 0 0 1 2.5-1.8"/>',
    perfume:'<path d="M6 10h12v10.5H6V10ZM9.5 10V7h5v3M11 7V4h2v3M16 4.5h2.5"/><circle cx="12" cy="15" r="2"/>',
    lotus:'<path d="M12 19c-3-2-4.5-5.5-3-10 1.3 1 2.4 2.3 3 4 .6-1.7 1.7-3 3-4 1.5 4.5 0 8-3 10ZM12 19c-4 0-8-2-9-6 2-.5 4 0 5.5 1M12 19c4 0 8-2 9-6-2-.5-4 0-5.5 1"/>',
    drop:'<path d="M12 3s6.5 7 6.5 11.5a6.5 6.5 0 0 1-13 0C5.5 10 12 3 12 3Z"/><path d="M9 15a3 3 0 0 0 3 3"/>',
    sparkles:'<path d="M10 3.5 11.6 8.4 16.5 10l-4.9 1.6L10 16.5l-1.6-4.9L3.5 10l4.9-1.6L10 3.5ZM18 14l.8 2.2 2.2.8-2.2.8L18 20l-.8-2.2-2.2-.8 2.2-.8L18 14Z"/>',
    tooth:'<path d="M7.5 3.5c2 0 3 1 4.5 1s2.5-1 4.5-1C19 3.5 20 6 19.5 9c-.4 2.3-1.5 3.5-1.8 6-.3 2.5-1 5.5-2.5 5.5-2 0-1.5-5-3.2-5s-1.2 5-3.2 5c-1.5 0-2.2-3-2.5-5.5-.3-2.5-1.4-3.7-1.8-6C4 6 5 3.5 7.5 3.5Z"/>',
    glasses:'<circle cx="6.5" cy="14" r="3.5"/><circle cx="17.5" cy="14" r="3.5"/><path d="M10 14c1.2-1 2.8-1 4 0M3 14l1.5-6.5L7 6.5M21 14l-1.5-6.5L17 6.5"/>',
    pill:'<path d="M10.5 20.5a5 5 0 0 1-7-7l6-6a5 5 0 0 1 7 7l-6 6ZM7 10l7 7"/>',
    dumbbell:'<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>',
    yoga:'<circle cx="12" cy="4.5" r="2"/><path d="M12 7.5v6M5 9.5l7 2 7-2M8 21l4-7.5 4 7.5M6 21h4M14 21h4"/>',
    bike:'<circle cx="6" cy="16" r="3.5"/><circle cx="18" cy="16" r="3.5"/><path d="M6 16 9.5 9h6L18 16M12 16 9.5 9M8.5 6.5h3M15.5 9 14 5.5h2.5"/>',
    car:'<path d="M4 16v-4l2-5h12l2 5v4H4ZM4 12h16M4 16v2.5h3V16M17 16v2.5h3V16"/><circle cx="7.5" cy="14" r=".7"/><circle cx="16.5" cy="14" r=".7"/>',
    wrench:'<path d="M14.5 6.5a4.5 4.5 0 0 0 5.5 5.5L13 19a2.8 2.8 0 0 1-4-4l7-7A4.5 4.5 0 0 1 14.5 6.5Zm0 0 3-3"/>',
    key:'<circle cx="7.5" cy="15.5" r="4"/><path d="M10.5 12.5 20 3M16.5 6.5l2.5 2.5M14 9l2 2"/>',
    shirt:'<path d="M8 3.5 4 6l-1.5 4.5 3 1V20.5h13V11.5l3-1L20 6l-4-2.5c-.5 1.5-2 2.5-4 2.5S8.5 5 8 3.5Z"/>',
    shoe:'<path d="M3 17v-6.5l4-.5 3 3.5 7 1.5c2.5.5 4 1.5 4 3v1H3ZM3 14h18M10 13l1.5-2M12.5 14l1.5-2"/>',
    gem:'<path d="M7 4h10l4 5-9 11L3 9l4-5ZM3 9h18M12 20 8.5 9 10 4M12 20l3.5-11L14 4"/>',
    washer:'<path d="M5 3h14v18H5V3ZM5 7h14"/><circle cx="12" cy="14" r="4"/><path d="M8 5h.01M11 5h.01"/>',
    book:'<path d="M4 4.5h6a2 2 0 0 1 2 2V20a2 2 0 0 0-2-2H4V4.5ZM20 4.5h-6a2 2 0 0 0-2 2V20a2 2 0 0 1 2-2h6V4.5Z"/>',
    music:'<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
    camera:'<path d="M4 8h3l2-3h6l2 3h3v11H4V8Z"/><circle cx="12" cy="13" r="3.5"/>',
    phone:'<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    gamepad:'<path d="M7 7h10a5 5 0 0 1 4.8 6.4l-1 3.4a2.3 2.3 0 0 1-4 .8L15 16H9l-1.8 1.6a2.3 2.3 0 0 1-4-.8l-1-3.4A5 5 0 0 1 7 7ZM7.5 10.5v3M6 12h3M15.5 11.5h.01M17.5 13h.01"/>',
    bone:'<path d="M17 10.5 10.5 17a2.5 2.5 0 1 1-3.5 3.5 2.5 2.5 0 1 1-3.5-3.5A2.5 2.5 0 1 1 7 13.5L13.5 7A2.5 2.5 0 1 1 17 3.5a2.5 2.5 0 1 1 3.5 3.5 2.5 2.5 0 1 1-3.5 3.5Z"/>',
    plant:'<path d="M7 14h10l-1.5 7h-7L7 14ZM12 14V8M12 9c-1-3-4-4-6.5-3.5C6 8.5 9 10 12 9ZM12 8c1-3 4-4 6.5-3.5C18 7.5 15 9 12 8Z"/>',
    home:'<path d="M4 11 12 4l8 7v9.5H4V11ZM10 20.5V15h4v5.5"/>',
    baby:'<circle cx="12" cy="11" r="7.5"/><path d="M9.5 13.5a3.5 3.5 0 0 0 5 0M9.5 10h.01M14.5 10h.01M12 3.5c0 1.5 1 2 2 2"/>',
    palette:'<path d="M12 3a9 9 0 1 0 0 18c1.3 0 1.8-1 1.3-2-.6-1.2.2-2.5 1.6-2.5H17a4 4 0 0 0 4-4C21 7 17 3 12 3Z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>',
    ticket:'<path d="M3 8a2 2 0 0 0 0 4v0a2 2 0 0 1 0 4v2h18v-2a2 2 0 0 1 0-4 2 2 0 0 0 0-4V6H3v2ZM14 6v2M14 11v2M14 16v2"/>',
    truck:'<path d="M2.5 6h11v10h-11V6ZM13.5 9.5h4l3 3.5V16h-7"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
    bolt:'<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/>',
    sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
    check:'<path d="m6 12.5 4 4 8-9"/>',
    gift:'<path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-2 0-5-.6-5-2.6C7 2 11 2.5 12 7Zm0 0c2 0 5-.6 5-2.6C17 2 13 2.5 12 7Z"/>',
    star:'<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z"/>',
    heart:'<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10Z"/>',
    coffee:'<path d="M5 8h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5V8ZM17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 3v2M11 3v2M14 3v2"/>',
    scissors:'<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.1 8.1 20 20M8.1 15.9 20 4"/>',
    utensils:'<path d="M5 3v8a2 2 0 0 0 2 2v8M9 3v8a2 2 0 0 1-2 2M7 3v6M17 21V3c-2 1.5-3 4-3 7v3h3"/>',
    paw:'<circle cx="7" cy="10" r="1.8"/><circle cx="10.5" cy="6" r="1.8"/><circle cx="14.5" cy="6" r="1.8"/><circle cx="18" cy="10" r="1.8"/><path d="M12.5 11c-3 0-5.5 4-5.5 6.2C7 19 8.5 20 10 19.6c1-.3 1.6-.6 2.5-.6s1.5.3 2.5.6c1.5.4 3-.6 3-2.4C18 15 15.5 11 12.5 11Z"/>',
    flower:'<circle cx="12" cy="12" r="2.5"/><path d="M12 9.5C10 6 10.5 3 12 3s2 3 0 6.5ZM12 14.5c2 3.5 1.5 6.5 0 6.5s-2-3 0-6.5ZM9.5 12C6 14 3 13.5 3 12s3-2 6.5 0ZM14.5 12c3.5-2 6.5-1.5 6.5 0s-3 2-6.5 0Z"/>',
    smile:'<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01"/>',
    bag:'<path d="M5 8h14l-1 12H6L5 8ZM9 8V6a3 3 0 0 1 6 0v2"/>',
    trophy:'<path d="M8 4h8v5a4 4 0 0 1-8 0V4ZM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4v3h-4z"/>',
    crown:'<path d="m3 8 4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8Z"/>'
  };
  // Allowed design values (the database keeps the same list).
  var DESIGN={background:['solid','gradient','dots','lines'],stamp_icon:['star', 'check', 'heart', 'smile', 'coffee', 'utensils', 'scissors', 'bag', 'flower', 'paw', 'meat', 'drumstick', 'knife', 'fish', 'bread', 'croissant', 'cake', 'cupcake', 'donut', 'cookie', 'icecream', 'pizza', 'burger', 'sandwich', 'chef', 'cheese', 'apple', 'carrot', 'leaf', 'wine', 'beer', 'cocktail', 'tea', 'basket', 'comb', 'razor', 'mustache', 'lipstick', 'nail', 'brush', 'eye', 'mirror', 'perfume', 'lotus', 'drop', 'sparkles', 'tooth', 'glasses', 'pill', 'dumbbell', 'yoga', 'bike', 'car', 'wrench', 'key', 'shirt', 'shoe', 'gem', 'washer', 'book', 'music', 'camera', 'phone', 'gamepad', 'bone', 'plant', 'home', 'baby', 'palette', 'ticket', 'truck', 'bolt', 'sun'],reward_icon:['gift','star','heart','coffee','trophy','crown'],stamp_shape:['circle','rounded','square'],empty_style:['dashed','solid','soft'],font:['modern','classic','elegant','rounded'],corner:['round','soft','sharp'],header_align:['left','center'],logo_size:['s','m','l']};
  function hex(v){return /^#[0-9a-f]{6}$/i.test(v||'')?v:''}
  function clean(d){
    d=d&&typeof d==='object'?d:{};var o={};
    Object.keys(DESIGN).forEach(function(k){if(DESIGN[k].indexOf(d[k])>=0)o[k]=d[k]});
    ['text_color','accent_color','gradient_to'].forEach(function(k){if(hex(d[k]))o[k]=d[k]});
    ['show_business_name','logo_plate'].forEach(function(k){if(typeof d[k]==='boolean')o[k]=d[k]});
    if(typeof d.tagline==='string'&&d.tagline.trim())o.tagline=d.tagline.trim().slice(0,80);
    return o;
  }
  // SB Marketing brand template: navy card, yellow stamps and a yellow progress banner.
  var BRAND={paper:'#111827',accent:'#F1CA4B'};
  function lum(h){return[1,3,5].map(function(i){var c=parseInt(h.substr(i,2),16)/255;return c<=.03928?c/12.92:Math.pow((c+.055)/1.055,2.4)}).reduce(function(a,c,i){return a+c*[.2126,.7152,.0722][i]},0)}
  function contrast(a,b){var x=lum(a),y=lum(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
  var S='.public-loyalty.lc';
  var CSS=S+'{position:relative;display:flex;flex-direction:column;min-height:0;padding:20px;border-radius:22px;color:var(--card-ink);overflow:hidden;box-shadow:0 18px 40px -20px rgba(11,18,32,.6)}'
    +S+' header{display:flex;gap:10px;align-items:center;min-height:0;margin:0 0 16px}'
    +S+' header small{font-size:14px;font-weight:700;line-height:1.25;opacity:1}'
    +S+' .lc-mark{display:grid;flex:none;place-items:center;width:36px;height:36px;border-radius:50%;background:var(--card-accent);color:var(--card-accent-ink)}'
    +S+' .lc-mark svg{width:19px;height:19px}'
    +S+' .public-logo{display:block;max-width:96px;max-height:40px;padding:4px;border-radius:8px;background:#fff;object-fit:contain}'
    +S+' .logo-placeholder{display:grid;flex:none;place-items:center;width:46px;height:36px;border:1.5px dashed currentColor;border-radius:8px;font-size:9px;font-weight:600;line-height:1.1;text-align:center;opacity:.8}'
    +S+' .lc-label{margin:0;color:var(--card-accent);font-size:15px;font-weight:700;line-height:1.3;letter-spacing:0;overflow-wrap:anywhere}'
    +S+' .lc-count{display:flex;gap:8px;align-items:baseline;margin:6px 0 18px;line-height:1}'
    +S+' .lc-count b{font-size:46px;font-weight:800;letter-spacing:-.03em;font-variant-numeric:tabular-nums}'
    +S+' .lc-count em{font-size:17px;font-style:normal;font-weight:500;opacity:.7}'
    +S+' svg{flex:none;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}'
    +S+' .stamp-row{display:grid;grid-template-columns:repeat(var(--stamps,5),minmax(0,1fr));gap:10px;max-width:none}'
    +S+' .stamp-row i{display:grid;place-items:center;aspect-ratio:1;border:1.5px dashed color-mix(in srgb,var(--card-ink) 32%,transparent);border-radius:50%;background:transparent;color:color-mix(in srgb,var(--card-ink) 38%,transparent);box-shadow:none}'
    +S+' .stamp-row i svg{width:50%;height:50%;stroke:currentColor;stroke-width:1.8}'
    +S+' .stamp-row i.filled{border:1.5px solid var(--card-accent);background:var(--card-accent);color:var(--card-accent-ink);box-shadow:0 6px 14px -6px rgba(0,0,0,.5)}'
    +S+' .stamp-row i.filled svg{stroke:var(--card-accent-ink);stroke-width:2}'
    +S+' .lc-terms{margin:16px 0 0;padding:0;font-size:11px;line-height:1.4;opacity:.65}'
    +S+' .card-tagline{margin:-10px 0 16px;font-size:13px;line-height:1.35;opacity:.8}'
    +S+' .stamp-row i.lc-tier:not(.filled){border:1.5px solid var(--card-accent);color:var(--card-accent)}'
    +S+' .lc-steps{display:flex;flex-wrap:wrap;gap:6px;margin:14px 0 0;padding:0}'
    +S+' .lc-steps span{display:inline-flex;gap:5px;align-items:center;padding:4px 9px;border-radius:999px;background:color-mix(in srgb,var(--card-ink) 10%,transparent);font-size:11.5px;font-weight:600;line-height:1.2}'
    +S+' .lc-steps span.is-done{background:var(--card-accent);color:var(--card-accent-ink)}'
    +S+' .lc-steps svg{width:13px;height:13px}'+S+' .lc-steps b{font-weight:800}'
    +S+' .stamp-row i.fresh{animation:lcStamp .7s cubic-bezier(.3,1.6,.5,1) both;animation-delay:calc(.3s + var(--i,0) * 50ms)}'
    +'@keyframes lcStamp{0%{transform:scale(.2) rotate(-25deg);opacity:0}60%{transform:scale(1.18) rotate(6deg);opacity:1}100%{transform:none}}'
    +'@media (prefers-reduced-motion:reduce){'+S+' .stamp-row i.fresh{animation:none}}'
    +'.lc-wrap{display:grid;gap:10px}'
    +'.lc-banner{display:flex;gap:12px;align-items:center;margin:0;padding:14px 16px;border-radius:18px;background:var(--card-accent);color:var(--card-accent-ink);font-size:15px;font-weight:700;line-height:1.3;box-shadow:0 10px 24px -16px rgba(11,18,32,.5)}'
    +'.lc-banner svg{flex:none;width:30px;height:30px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}'
    +'.lc-banner.is-done{background:#16a34a;color:#fff}'
    +S+'.is-preview{padding:16px;border-radius:18px}'+S+'.is-preview .lc-count b{font-size:36px}'+S+'.is-preview .stamp-row{gap:7px}'+S+'.is-preview .lc-label{font-size:13px}'
    +'.lc-wrap.is-preview .lc-banner{padding:11px 13px;border-radius:14px;font-size:12.5px}.lc-wrap.is-preview .lc-banner svg{width:24px;height:24px}'
    +S+'.shape-rounded .stamp-row i{border-radius:28%}'+S+'.shape-square .stamp-row i{border-radius:10%}'
    +S+'.empty-solid .stamp-row i:not(.filled){border-style:solid}'+S+'.empty-soft .stamp-row i:not(.filled){border-color:transparent;background:color-mix(in srgb,var(--card-ink) 10%,transparent)}'
    +S+'.font-classic .lc-count b,'+S+'.font-classic .lc-label{font-family:Georgia,"Times New Roman",serif}'
    +S+'.font-elegant .lc-count b,'+S+'.font-elegant .lc-label{font-family:Didot,"Bodoni 72","Playfair Display",Georgia,serif;font-weight:600}'
    +S+'.font-rounded{font-family:ui-rounded,"SF Pro Rounded",Nunito,"Arial Rounded MT Bold",system-ui,sans-serif}'
    +S+'.corner-soft{border-radius:12px}'+S+'.corner-sharp{border-radius:4px}'
    +S+'.align-center header{flex-direction:column;justify-content:center}'+S+'.align-center .lc-label,'+S+'.align-center .card-tagline,'+S+'.align-center .lc-terms{text-align:center}'+S+'.align-center .lc-count{justify-content:center}'
    +S+'.logo-s .public-logo{max-height:30px;max-width:76px}'+S+'.logo-l .public-logo{max-height:64px;max-width:150px}'
    +S+'.no-plate .public-logo{padding:0;background:transparent}'+S+'.no-name header small{display:none}'
    +'@media (max-width:420px){'+S+':not(.is-preview) .lc-count b{font-size:40px}'+S+':not(.is-preview) .stamp-row{gap:8px}}';
  function injectCss(){if(typeof document==='undefined'||document.getElementById('loyalty-card-design-css'))return;var s=document.createElement('style');s.id='loyalty-card-design-css';s.textContent=CSS;document.head.appendChild(s)}
  function background(color,d,text,custom){
    if(d.background==='gradient')return'background:linear-gradient(135deg,'+color+','+(d.gradient_to||(text==='#ffffff'?'#000000':'#ffffff'))+')';
    if(d.background==='dots')return'background:radial-gradient(color-mix(in srgb,'+text+' 16%,transparent) 1.2px,transparent 1.6px) 0 0/14px 14px,'+color;
    if(d.background==='lines')return'background:repeating-linear-gradient(135deg,color-mix(in srgb,'+text+' 9%,transparent) 0 2px,transparent 2px 13px),'+color;
    return custom?'background:'+color:'background:radial-gradient(circle at 100% 0,rgba(241,202,75,.16),transparent 48%),'+color;
  }
  var STORE='<path d="M4 10v10h16V10M3 6l2-3h14l2 3v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0V6ZM10 20v-5h4v5"/>';
  // card: business_name, name, reward_description, terms, points_required, primary_color, logo, placeholder, design, lang, extra_rewards [{at, description}]
  // opts.fresh: how many of the last filled stamps were just earned (they get a small animation).
  function html(card,points,preview,opts){
    injectCss();
    var fresh=Math.max(0,Number(opts&&opts.fresh)||0),d=clean(card.design),en=card.lang==='en';
    var custom=hex(card.primary_color),color=custom||BRAND.paper,text=d.text_color||ink(color),required=Number(card.points_required)||10,have=Math.max(0,Math.min(Number(points)||0,required));
    var accent=d.accent_color||BRAND.accent;if(contrast(accent,color)<1.8)accent=text;
    var stampIcon=svg(ICONS[d.stamp_icon]||ICONS.star),rewardIcon=svg(ICONS[d.reward_icon||'gift']),tag=preview?'h2':'h1';
    var cls=['public-loyalty','lc'];if(preview)cls.push('is-preview');
    if(d.stamp_shape&&d.stamp_shape!=='circle')cls.push('shape-'+d.stamp_shape);if(d.empty_style&&d.empty_style!=='dashed')cls.push('empty-'+d.empty_style);
    if(d.font&&d.font!=='modern')cls.push('font-'+d.font);if(d.corner&&d.corner!=='round')cls.push('corner-'+d.corner);
    if(d.header_align==='center')cls.push('align-center');if(d.logo_size&&d.logo_size!=='m')cls.push('logo-'+d.logo_size);
    if(d.logo_plate===false)cls.push('no-plate');if(d.show_business_name===false)cls.push('no-name');
    var vars='--card-ink:'+text+';--card-paper:'+color+';--card-accent:'+accent+';--card-accent-ink:'+ink(accent);
    var logo=/^(https:|blob:)/.test(card.logo||'')?'<img class="public-logo" src="'+e(card.logo)+'" alt="">':card.placeholder?'<span class="logo-placeholder">'+(en?'Your logo':'Votre logo')+'</span>':'<span class="lc-mark" aria-hidden="true">'+svg(STORE)+'</span>';
    var tiers={};(Array.isArray(card.extra_rewards)?card.extra_rewards:[]).forEach(function(x){var a=Number(x&&x.at);if(a>=1&&a<required&&x.description)tiers[a]=String(x.description)});
    var next=Object.keys(tiers).map(Number).sort(function(a,b){return a-b}).filter(function(a){return a>have})[0]||required;
    var left=next-have,reward=next<required?tiers[next]:card.reward_description||'';
    var banner=left<=0?(en?'Reward unlocked: ':'Récompense débloquée : ')+reward:(en?left+' more visit'+(left>1?'s':'')+' until: ':'Encore '+left+' visite'+(left>1?'s':'')+' avant : ')+reward;
    var steps=Object.keys(tiers).length?'<p class="lc-steps">'+Object.keys(tiers).map(Number).sort(function(a,b){return a-b}).concat([required]).map(function(a){return'<span class="'+(a<=have?'is-done':'')+'">'+svg(ICONS.gift)+'<b>'+a+'</b> '+e(a<required?tiers[a]:card.reward_description||'')+'</span>'}).join('')+'</p>':'';
    return '<div class="lc-wrap'+(preview?' is-preview':'')+'" style="'+vars+'"><section class="'+cls.join(' ')+'" style="'+vars+';color:'+text+';'+background(color,d,text,!!custom)+'">'
      +'<header>'+logo+'<small>'+e(card.business_name)+'</small></header>'
      +'<'+tag+' class="lc-label">'+e(card.name||(en?'Your loyalty card':'Votre carte de fidélité'))+'</'+tag+'>'
      +(d.tagline?'<p class="card-tagline">'+e(d.tagline)+'</p>':'')
      +'<p class="lc-count" aria-label="'+have+' / '+required+' '+(en?'visits':'visites')+'"><b>'+have+'/'+required+'</b><em>'+(en?'visits':'visites')+'</em></p>'
      +'<div class="stamp-row" style="--stamps:'+(required<=6?required:required===8||required===16?4:required===12||required===18?6:5)+'" aria-hidden="true">'+Array.from({length:required},function(_,i){return '<i class="'+(i<have?'filled'+(i>=have-fresh?' fresh':''):'')+(tiers[i+1]?' lc-tier':'')+'" style="--i:'+i+'">'+((i===required-1||tiers[i+1])&&i>=have?rewardIcon:stampIcon)+'</i>'}).join('')+'</div>'
      +steps+(card.terms?'<p class="lc-terms card-terms">'+e(card.terms)+'</p>':'')+'</section>'
      +'<p class="lc-banner'+(left<=0?' is-done':'')+'">'+rewardIcon+'<span>'+e(banner)+'</span></p></div>';
  }
  return{html:html,ink:ink,clean:clean,ICONS:ICONS,DESIGN:DESIGN,BRAND:BRAND};
})();
