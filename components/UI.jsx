import { useEffect } from 'react';

// ISO 3166-1 alpha-2 code -> English short name, used to give flag images
// real descriptive alt text (previously just the raw 2-letter code, e.g.
// alt="DE" — not meaningful for screen readers or image-search crawlers).
const COUNTRY_NAMES = {AF:"Afghanistan",AL:"Albania",DZ:"Algeria",AS:"American Samoa",AD:"Andorra",AO:"Angola",AI:"Anguilla",AQ:"Antarctica",AG:"Antigua and Barbuda",AR:"Argentina",AM:"Armenia",AW:"Aruba",AU:"Australia",AT:"Austria",AZ:"Azerbaijan",BS:"Bahamas",BH:"Bahrain",BD:"Bangladesh",BB:"Barbados",BY:"Belarus",BE:"Belgium",BZ:"Belize",BJ:"Benin",BM:"Bermuda",BT:"Bhutan",BO:"Bolivia",BA:"Bosnia and Herzegovina",BW:"Botswana",BR:"Brazil",BN:"Brunei",BG:"Bulgaria",BF:"Burkina Faso",BI:"Burundi",KH:"Cambodia",CM:"Cameroon",CA:"Canada",CV:"Cabo Verde",KY:"Cayman Islands",CF:"Central African Republic",TD:"Chad",CL:"Chile",CN:"China",CO:"Colombia",KM:"Comoros",CG:"Congo",CD:"DR Congo",CK:"Cook Islands",CR:"Costa Rica",CI:"Ivory Coast",HR:"Croatia",CU:"Cuba",CW:"Curacao",CY:"Cyprus",CZ:"Czechia",DK:"Denmark",DJ:"Djibouti",DM:"Dominica",DO:"Dominican Republic",EC:"Ecuador",EG:"Egypt",SV:"El Salvador",GQ:"Equatorial Guinea",ER:"Eritrea",EE:"Estonia",SZ:"Eswatini",ET:"Ethiopia",FJ:"Fiji",FI:"Finland",FR:"France",GA:"Gabon",GM:"Gambia",GE:"Georgia",DE:"Germany",GH:"Ghana",GI:"Gibraltar",GR:"Greece",GL:"Greenland",GD:"Grenada",GU:"Guam",GT:"Guatemala",GG:"Guernsey",GN:"Guinea",GW:"Guinea-Bissau",GY:"Guyana",HT:"Haiti",HN:"Honduras",HK:"Hong Kong",HU:"Hungary",IS:"Iceland",IN:"India",ID:"Indonesia",IR:"Iran",IQ:"Iraq",IE:"Ireland",IM:"Isle of Man",IL:"Israel",IT:"Italy",JM:"Jamaica",JP:"Japan",JE:"Jersey",JO:"Jordan",KZ:"Kazakhstan",KE:"Kenya",KI:"Kiribati",KW:"Kuwait",KG:"Kyrgyzstan",LA:"Laos",LV:"Latvia",LB:"Lebanon",LS:"Lesotho",LR:"Liberia",LY:"Libya",LI:"Liechtenstein",LT:"Lithuania",LU:"Luxembourg",MO:"Macao",MG:"Madagascar",MW:"Malawi",MY:"Malaysia",MV:"Maldives",ML:"Mali",MT:"Malta",MH:"Marshall Islands",MR:"Mauritania",MU:"Mauritius",MX:"Mexico",FM:"Micronesia",MD:"Moldova",MC:"Monaco",MN:"Mongolia",ME:"Montenegro",MS:"Montserrat",MA:"Morocco",MZ:"Mozambique",MM:"Myanmar",NA:"Namibia",NR:"Nauru",NP:"Nepal",NL:"Netherlands",NC:"New Caledonia",NZ:"New Zealand",NI:"Nicaragua",NE:"Niger",NG:"Nigeria",NU:"Niue",KP:"North Korea",MK:"North Macedonia",NO:"Norway",OM:"Oman",PK:"Pakistan",PW:"Palau",PS:"Palestine",PA:"Panama",PG:"Papua New Guinea",PY:"Paraguay",PE:"Peru",PH:"Philippines",PL:"Poland",PT:"Portugal",PR:"Puerto Rico",QA:"Qatar",RE:"Reunion",RO:"Romania",RU:"Russia",RW:"Rwanda",KN:"Saint Kitts and Nevis",LC:"Saint Lucia",VC:"Saint Vincent and the Grenadines",WS:"Samoa",SM:"San Marino",ST:"Sao Tome and Principe",SA:"Saudi Arabia",SN:"Senegal",RS:"Serbia",SC:"Seychelles",SL:"Sierra Leone",SG:"Singapore",SK:"Slovakia",SI:"Slovenia",SB:"Solomon Islands",SO:"Somalia",ZA:"South Africa",KR:"South Korea",SS:"South Sudan",ES:"Spain",LK:"Sri Lanka",SD:"Sudan",SR:"Suriname",SE:"Sweden",CH:"Switzerland",SY:"Syria",TW:"Taiwan",TJ:"Tajikistan",TZ:"Tanzania",TH:"Thailand",TL:"Timor-Leste",TG:"Togo",TO:"Tonga",TT:"Trinidad and Tobago",TN:"Tunisia",TR:"Turkey",TM:"Turkmenistan",TV:"Tuvalu",UG:"Uganda",UA:"Ukraine",AE:"United Arab Emirates",GB:"United Kingdom",US:"United States",UY:"Uruguay",UZ:"Uzbekistan",VU:"Vanuatu",VA:"Vatican City",VE:"Venezuela",VN:"Vietnam",VG:"British Virgin Islands",VI:"U.S. Virgin Islands",YE:"Yemen",ZM:"Zambia",ZW:"Zimbabwe"};
import { BG2, BG3, BDR, TXT, MUT, DIM, ORG, GRN, SANS, DISP, BADGES, R_CARD, R_BTN } from '../lib/constants';

export function Btn({children,onClick,variant="orange",small=false,full=false,disabled=false,style:sx={}}){
  // "orange" / "gold" are the one primary action on a screen; use "ghost" or "subtle" for the rest.
  const v={
    orange:{background:ORG,color:"#000",border:"1px solid transparent"},
    gold:{background:ORG,color:"#000",border:"1px solid transparent"},
    ghost:{background:"rgba(255,255,255,0.08)",color:TXT,border:"1px solid rgba(255,255,255,0.14)"},
    subtle:{background:"transparent",color:MUT,border:`1px solid ${BDR}`},
    danger:{background:"transparent",color:"#f87171",border:"1px solid rgba(248,113,113,0.5)"},
    approve:{background:"transparent",color:GRN,border:`1px solid ${ORG}`},
  }[variant]||{};
  return <button onClick={onClick} disabled={disabled} style={{...v,fontFamily:SANS,fontWeight:700,fontSize:small?12:14,cursor:"pointer",borderRadius:R_BTN,padding:small?"6px 14px":"11px 22px",width:full?"100%":"auto",lineHeight:1.2,transition:"opacity .15s",...(disabled?{opacity:.5,cursor:"not-allowed"}:null),...sx}} onMouseEnter={e=>{if(!disabled)e.currentTarget.style.opacity=".85";}} onMouseLeave={e=>{e.currentTarget.style.opacity="1";}}>{children}</button>;
}

export function Card({children,style:sx={}}){
  return <div style={{background:BG2,border:`1px solid ${BDR}`,borderRadius:R_CARD,padding:24,...sx}}>{children}</div>;
}

export function Field({label,type="text",value,onChange,placeholder,min,max,required,autoFocus,suffix}){
  return <div style={{marginBottom:16}}>
    <label style={{display:"block",fontFamily:SANS,fontSize:13,fontWeight:600,color:MUT,marginBottom:6}}>{label}{required&&<span style={{color:ORG,marginLeft:2}}>*</span>}</label>
    <div style={{position:"relative"}}>
      <input type={type} value={value} onChange={onChange} placeholder={placeholder} min={min} max={max} autoFocus={autoFocus}
        style={{width:"100%",background:BG3,border:`1px solid ${BDR}`,borderRadius:R_BTN,padding:suffix?"11px 48px 11px 14px":"11px 14px",color:TXT,fontFamily:SANS,fontSize:15,outline:"none",boxSizing:"border-box",transition:"border-color .2s"}}
        onFocus={e=>e.target.style.borderColor=ORG} onBlur={e=>e.target.style.borderColor=BDR}/>
      {suffix&&<div style={{position:"absolute",right:10,top:"50%",transform:"translateY(-50%)"}}>{suffix}</div>}
    </div>
  </div>;
}

export function PhotoField({label,value,onChange,required}){
  return <div style={{marginBottom:16}}>
    <label style={{display:"block",fontFamily:SANS,fontSize:13,fontWeight:600,color:MUT,marginBottom:6}}>{label}{required&&<span style={{color:ORG,marginLeft:2}}>*</span>}</label>
    <div style={{border:`1px dashed rgba(255,255,255,0.18)`,borderRadius:R_CARD-4,padding:16,background:"rgba(255,255,255,0.02)",textAlign:"center"}}>
      {value?<><img src={value} alt="" style={{maxHeight:100,maxWidth:"100%",marginBottom:6,objectFit:"cover",borderRadius:8}}/><div style={{fontFamily:SANS,fontSize:12,color:GRN}}>Photo uploaded</div></>:<div style={{color:DIM,fontFamily:SANS,fontSize:13}}>No photo selected</div>}
      <input type="file" accept="image/*" onChange={onChange} style={{display:"block",margin:"8px auto 0",fontFamily:SANS,fontSize:12,color:MUT}}/>
    </div>
  </div>;
}

export function Pill({label,color}){
  const map={approved:GRN,pending:"#f0b429",rejected:"#f87171",disabled:"#6b7280"};
  const c=map[color]||MUT;
  return <span style={{fontFamily:SANS,fontSize:12,fontWeight:600,color:c,background:`${c}18`,border:`1px solid ${c}44`,borderRadius:999,padding:"3px 10px",textTransform:"capitalize"}}>{label}</span>;
}

export function BadgePill({badge,small}){
  if(!badge||!BADGES[badge]) return null;
  const b=BADGES[badge];
  return <span style={{fontFamily:SANS,fontSize:small?11:12,fontWeight:600,color:b.color,background:b.bg,border:`1px solid ${b.border}`,borderRadius:999,padding:small?"2px 8px":"3px 11px",whiteSpace:"nowrap"}}>{b.icon} {b.label}</span>;
}

// Founding Member badge: pink star on a black disc with a glowing pink ring.
// One shared component so every place that shows a founding member looks the same.
// size = diameter in px. Usage: {org?.is_founding_member && <FoundingStar />}
const STAR_POINTS = (() => {
  const cx = 12, cy = 12.8, outer = 7.7, inner = 3.25, pts = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (-90 + i * 36) * Math.PI / 180;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
})();

export function FoundingStar({size=18,style:sx={}}){
  return <span title="Founding Member" style={{display:"inline-flex",marginLeft:6,verticalAlign:"middle",cursor:"default",lineHeight:0,...sx}}>
    <svg width={size} height={size} viewBox="0 0 24 24" role="img" aria-label="Founding Member" style={{display:"block",overflow:"visible",filter:`drop-shadow(0 0 2px ${ORG}) drop-shadow(0 0 6px ${ORG}) drop-shadow(0 0 12px rgba(255,0,144,0.5))`}}>
      <circle cx="12" cy="12" r="10.5" fill="#000" stroke={ORG} strokeWidth="1.4"/>
      <polygon points={STAR_POINTS} fill={ORG} stroke={ORG} strokeWidth="0.6" strokeLinejoin="round"/>
    </svg>
  </span>;
}

export function Overlay({children,onClose}){
  useEffect(()=>{
    const onKey=e=>{if(e.key==="Escape"&&onClose)onClose();};
    window.addEventListener("keydown",onKey);
    return()=>window.removeEventListener("keydown",onKey);
  },[onClose]);
  return <div onClick={onClose} role="presentation" style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.8)",zIndex:700,display:"flex",alignItems:"center",justifyContent:"center",padding:20,backdropFilter:"blur(4px)"}}>
    <div role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()} style={{background:BG2,border:`1px solid ${BDR}`,borderRadius:R_CARD+4,width:"100%",maxWidth:520,padding:30,position:"relative",boxShadow:"0 24px 80px rgba(0,0,0,0.5)",maxHeight:"92vh",overflowY:"auto"}}>
      <button onClick={onClose} aria-label="Close" style={{position:"absolute",top:14,right:14,width:32,height:32,borderRadius:"50%",background:"rgba(255,255,255,0.06)",border:"none",color:MUT,fontSize:16,cursor:"pointer",lineHeight:1}}>✕</button>
      {children}
    </div>
  </div>;
}

export function countryFlag(code){
  if(!code) return null;
  const name = COUNTRY_NAMES[code.toUpperCase()] || code;
  return <img src={`https://flagcdn.com/160x120/${code.toLowerCase()}.png`} alt={`${name} flag`} style={{width:20,height:15,objectFit:"cover",borderRadius:2,display:"inline-block",verticalAlign:"middle",marginLeft:6}} loading="lazy"/>;
}
