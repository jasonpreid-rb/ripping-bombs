import { useState } from 'react'
import { useRouter } from 'next/router'
import { SeoPage } from '../components/SeoPageLayout'
import { ORG, MUT, TXT, BG2, BG3, BDR, DIM, SANS } from '../lib/constants'

const POINTS = [
  { pos: '1st',  pts: 100, medal: '' },
  { pos: '2nd',  pts: 70,  medal: '' },
  { pos: '3rd',  pts: 50,  medal: '' },
  { pos: '4th',  pts: 40,  medal: null },
  { pos: '5th',  pts: 30,  medal: null },
  { pos: '6th',  pts: 20,  medal: null },
  { pos: '7th+', pts: 10,  medal: null },
]

const CATEGORIES = [
  { label: 'Bomb Squad 400+',     desc: 'Men 17+ with a longest drive of 400 yards or more' },
  { label: 'Bomb Squad 300+',     desc: 'Men 17+ with a longest drive of 300–399 yards' },
  { label: "Men's Open",          desc: 'Men 17+ with a longest drive under 300 yards, any handicap' },
  { label: 'Women',               desc: 'All ages, all handicaps' },
  { label: '13 & Under',          desc: 'Age 13 and under' },
  { label: 'Youth',               desc: 'Age 14–16' },
]

const TOURNAMENTS = [
  { name: 'Tournament 1', weeks: 'Weeks 1–13',  dates: 'Jan 1 – Apr 1, 2027' },
  { name: 'Tournament 2', weeks: 'Weeks 14–26', dates: 'Apr 2 – Jul 1, 2027' },
  { name: 'Tournament 3', weeks: 'Weeks 27–39', dates: 'Jul 2 – Sep 30, 2027' },
  { name: 'Tournament 4', weeks: 'Weeks 40–52', dates: 'Oct 1 – Dec 30, 2027' },
]

const FAQS = [
  { q: 'Who can enter the 2027 Golf Simulator League?', a: 'Any registered simulator account. If you don\'t have an account yet, registration is free and takes under 2 minutes. Simulator accounts are auto-approved instantly.' },
  { q: 'Do I need to choose a category?', a: 'No. Your category is worked out automatically from your gender, your age and your longest drive, so there is nothing to pick and nothing to get wrong. You compete in one category.' },
  { q: 'What is the Bomb Squad, and can my category change?', a: 'Bomb Squad is for men who hit it long, and you earn your place. Men start in Men\'s Open. The moment you record a drive of 300 yards or more you move up to Bomb Squad 300+, and at 400 yards to Bomb Squad 400+. Your category is based on your longest drive, so one big hit keeps you in the Bomb Squad even if your next drive is shorter. Points you have already earned stay in the category you earned them in. Each tournament starts fresh, so you begin it in Men\'s Open again until you hit 300. Women, 13 & Under and Youth stay in their own categories at any distance.' },
  { q: 'How is the 2027 season structured?', a: 'The season is divided into four tournaments of 13 weeks each — Tournament 1 (Jan 1–Apr 1), Tournament 2 (Apr 2–Jul 1), Tournament 3 (Jul 2–Sep 30), and Tournament 4 (Oct 1–Dec 30). Each tournament runs its own weekly leaderboards and crowns its own champion in every category.' },
  { q: 'Do points reset between tournaments?', a: 'Yes. Your points reset to zero at the start of each new tournament, so everyone gets four fresh runs at a title over the course of the season.' },
  { q: 'Can I win more than one tournament?', a: 'Yes — you can win as many of the four tournaments as you can in your category.' },
  { q: 'How are weekly points awarded?', a: '1st place earns 100 points, 2nd earns 70, 3rd earns 50, 4th earns 40, 5th earns 30, 6th earns 20, and every other submission earns 10 points. You earn points every week you submit — consistency matters as much as distance.' },
  { q: 'Do my submissions before January 2027 count?', a: 'Points accumulation begins when the league launches in January 2027. Submitting now builds your record and gets you on the leaderboard ahead of Tournament 1.' },
  { q: 'Is there a limit on weekly submissions?', a: 'One drive per week. Only your best drive of the week counts toward your weekly points total.' },
  { q: 'What equipment is accepted?', a: <>Any calibrated launch monitor — Trackman, GCQuad, Foresight, Mevo+, and equivalents. A screenshot of the readout showing carry distance is required as evidence. Not sure if your readings are accurate? See our <a href="/sim-distance-real-or-fake" style={{color:ORG}}>guide on whether your simulator distance is real</a>.</> },
  { q: 'Is entry free?', a: 'Yes. Registering and competing in the 2027 Golf Simulator League is completely free.' },
]

export default function Championship2027Page() {
  const router = useRouter()
  const [openFaq, setOpenFaq] = useState(null)

  return (
    <SeoPage
      title="2027 Golf Simulator League Championship | Ripping Bombs"
      description="The Ripping Bombs 2027 Golf Simulator League — four 13-week tournaments, six categories, weekly leaderboards, all year."
    >
      <div style={{maxWidth:760,margin:'0 auto',padding:'0 0 80px'}}>

        {/* HERO */}
        <div style={{position:'relative',width:'100vw',marginLeft:'calc(50% - 50vw)',marginRight:'calc(50% - 50vw)',overflow:'hidden',display:'flex',alignItems:'center',justifyContent:'center',textAlign:'center'}}>
          <div style={{position:'absolute',inset:0,backgroundImage:"url('https://simlifegolf.com/wp-content/uploads/2022/12/20211013_133305-scaled.jpg')",backgroundSize:'cover',backgroundPosition:'center',filter:'brightness(0.35)',transform:'scale(1.05)'}}/>
          <div style={{position:'absolute',inset:0,background:'linear-gradient(rgba(0,0,0,0.6),rgba(0,0,0,0.5))'}}/>
          <div style={{position:'relative',zIndex:2,padding:'clamp(72px,12vw,120px) 20px clamp(72px,12vw,100px)',maxWidth:640}}>
            <div style={{display:'flex',gap:8,justifyContent:'center',flexWrap:'wrap',marginBottom:14}}>
              <div style={{fontFamily:SANS,fontSize:13,fontWeight:600,color:MUT,background:'rgba(255,0,144,0.15)',border:'1px solid rgba(255,255,255,0.14)',padding:'5px 16px',display:'inline-block',borderRadius:999}}>
                Launching January 2027
              </div>
              <div style={{fontFamily:SANS,fontSize:13,fontWeight:600,color:'rgba(255,255,255,0.75)',background:'rgba(255,255,255,0.08)',border:'1px solid rgba(255,255,255,0.25)',padding:'5px 16px',display:'inline-block',borderRadius:16}}>
                4 Tournaments · 13 Weeks Each
              </div>
            </div>
            <h1 style={{fontFamily:SANS,fontSize:'clamp(48px,8vw,80px)',color:'#fff',lineHeight:1.05,marginBottom:20,textShadow:'0 4px 32px rgba(0,0,0,0.5)',fontWeight:800,letterSpacing:-1.5}}>
              The world's biggest golf simulator league
            </h1>
            <div style={{fontFamily:SANS,fontSize:15,color:'rgba(255,255,255,0.75)',lineHeight:1.75,maxWidth:500,margin:'0 auto 32px'}}>
              Six categories. Four 13-week tournaments. One drive per week. The Ripping Bombs 2027 Golf Simulator League could be the largest competitive sim golf community on the planet.
            </div>
            <div style={{display:'flex',gap:10,justifyContent:'center',flexWrap:'wrap'}}>
              <button onClick={()=>router.push('/register')} style={{background:ORG,color:'#000',fontFamily:SANS,fontWeight:700,fontSize:14,padding:'14px 32px',border:'none',cursor:'pointer',borderRadius:8}}>
                Register free
              </button>
              <button onClick={()=>router.push('/leaderboard')} style={{background:'transparent',border:`1px solid rgba(255,255,255,0.3)`,color:'#fff',fontFamily:SANS,fontWeight:600,fontSize:14,padding:'14px 28px',cursor:'pointer',borderRadius:8}}>
                View Leaderboard
              </button>
            </div>
          </div>
        </div>

        <div style={{marginBottom:56}}/>

        {/* WHY IT'S BIG */}
        <div style={{marginBottom:56}}>
          <div style={{fontFamily:SANS,fontSize:13,fontWeight:600,color:MUT,marginBottom:12}}>Why this is different</div>
          <div style={{fontFamily:SANS,fontSize:28,color:TXT,marginBottom:16,fontWeight:700,letterSpacing:-0.5}}>A golf simulator league, open to everyone</div>
          <div style={{fontFamily:SANS,fontSize:14,color:MUT,lineHeight:1.85,marginBottom:16}}>
            Most golf competitions are one-day events. You show up, you hit, you go home. The 2027 Ripping Bombs Golf Simulator League is different — it runs across four 13-week tournaments throughout the year, each with its own weekly leaderboard resetting every Monday. Every drive you submit earns points toward that tournament's title, and every week is a chance to climb.
          </div>
          <div style={{fontFamily:SANS,fontSize:14,color:MUT,lineHeight:1.85}}>
            Because it's open to any registered simulator user anywhere in the world, with no entry fee and no travel required, this has the potential to become the largest amateur golf simulator league ever run. If you own a launch monitor, you're eligible.
          </div>
        </div>

        {/* SEASON CALENDAR */}
        <div style={{marginBottom:56}}>
          <div style={{fontFamily:SANS,fontSize:13,fontWeight:600,color:MUT,marginBottom:12}}>Season structure</div>
          <div style={{fontFamily:SANS,fontSize:28,color:TXT,marginBottom:8,fontWeight:700,letterSpacing:-0.5}}>Four tournaments. One season.</div>
          <div style={{fontFamily:SANS,fontSize:14,color:MUT,lineHeight:1.7,marginBottom:24}}>
            The 52-week season splits evenly into four tournaments of 13 weeks each (52 ÷ 4 = 13). Every tournament begins on day one of its first week and runs through the last day of its thirteenth — its own weekly leaderboards, its own champion, in every category.
          </div>

          <div style={{display:'flex',gap:2,marginBottom:6}}>
            {TOURNAMENTS.map((t,i)=>(
              <div key={i} style={{flex:1,height:8,background:i%2===0?ORG:'rgba(255,0,144,0.35)'}}/>
            ))}
          </div>
          <div style={{display:'flex',gap:2,marginBottom:20}}>
            {TOURNAMENTS.map((t,i)=>(
              <div key={i} style={{flex:1,fontFamily:SANS,fontSize:10,color:DIM,textAlign:i===0?'left':i===TOURNAMENTS.length-1?'right':'center'}}>{t.weeks}</div>
            ))}
          </div>

          <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(160px,1fr))',gap:2,background:BDR,borderRadius:16,overflow:'hidden'}}>
            {TOURNAMENTS.map((t,i)=>(
              <div key={i} style={{background:BG2,padding:'20px 20px'}}>
                <div style={{fontFamily:SANS,fontSize:13,fontWeight:600,color:MUT,marginBottom:6}}>{t.name}</div>
                <div style={{fontFamily:SANS,fontSize:18,color:TXT,marginBottom:6,fontWeight:700,letterSpacing:-0.2}}>{t.dates}</div>
                <div style={{fontFamily:SANS,fontSize:12,color:DIM}}>{t.weeks}</div>
              </div>
            ))}
          </div>
          <div style={{fontFamily:SANS,fontSize:13,color:DIM,lineHeight:1.7,marginTop:16}}>
            52 weeks ÷ 4 = 13-week tournaments, back to back all year. Dec 31 falls just outside week 52 as a single rest day before the next season opens.
          </div>
        </div>

        {/* POINTS TABLE */}
        <div style={{marginBottom:56}}>
          <div style={{fontFamily:SANS,fontSize:13,fontWeight:600,color:MUT,marginBottom:12}}>Points structure</div>
          <div style={{fontFamily:SANS,fontSize:28,color:TXT,marginBottom:20,fontWeight:700,letterSpacing:-0.5}}>Earn points every week</div>
          <div style={{border:`1px solid ${BDR}`,overflow:'hidden',marginBottom:16}}>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',background:BG3,borderBottom:`2px solid ${BDR}`}}>
              {['Position','Points',''].map((h,i)=>(
                <div key={i} style={{padding:'10px 20px',fontFamily:SANS,fontSize:13,fontWeight:600,color:MUT}}>{h}</div>
              ))}
            </div>
            {POINTS.map((row,i)=>(
              <div key={i} style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',borderBottom:i<POINTS.length-1?`1px solid ${BDR}`:'none',background:i===0?'rgba(255,0,144,0.05)':'transparent'}}>
                <div style={{padding:'14px 20px',fontFamily:SANS,fontWeight:700,fontSize:15,color:TXT,display:'flex',alignItems:'center',gap:8}}>
                  {row.medal&&<span>{row.medal}</span>}{row.pos}
                </div>
                <div style={{padding:'14px 20px',fontFamily:SANS,fontSize:22,color:i===0?ORG:MUT,fontWeight:700,letterSpacing:-0.2}}>{row.pts}</div>
                <div style={{padding:'14px 20px',fontFamily:SANS,fontSize:12,color:DIM,display:'flex',alignItems:'center'}}>
                  {i===POINTS.length-1?'Every submission counts':i===0?'Weekly category winner':`Weekly category #${i+1}`}
                </div>
              </div>
            ))}
          </div>
          <div style={{fontFamily:SANS,fontSize:13,color:DIM,lineHeight:1.7}}>
            Points are awarded per category, every week, inside each tournament. You compete against others in your category only — not the global field. Points reset to zero at the start of each new tournament.
          </div>
        </div>

        {/* HOW IT WORKS */}
        <div style={{marginBottom:56}}>
          <div style={{fontFamily:SANS,fontSize:13,fontWeight:600,color:MUT,marginBottom:12}}>How it works</div>
          <div style={{fontFamily:SANS,fontSize:28,color:TXT,marginBottom:24,fontWeight:700,letterSpacing:-0.5}}>Three steps to compete</div>
          {[
            {num:1,title:'Register a Simulator Account',body:'Free, takes under 2 minutes, auto-approved instantly. Select "Simulator / Individual" during registration.'},
            {num:2,title:'Get Placed in Your Category',body:'Nothing to choose. Your category is set automatically from your gender, age and longest drive. Hit 300 yards and you join the Bomb Squad.'},
            {num:3,title:'Submit One Drive Per Week',body:'Every week, submit your best drive with a screenshot of your launch monitor readout as evidence. Your weekly position earns you points toward that tournament\'s leaderboard. The more consistent you are, the higher you climb.'},
          ].map((step,i)=>(
            <div key={step.num} style={{display:'grid',gridTemplateColumns:'48px 1fr',gap:'0 20px'}}>
              <div style={{display:'flex',flexDirection:'column',alignItems:'center'}}>
                <div style={{width:48,height:48,borderRadius:'50%',display:'flex',alignItems:'center',justifyContent:'center',fontFamily:SANS,fontSize:20,color:ORG,background:'rgba(255,255,255,0.03)',border:`2px solid ${ORG}`,flexShrink:0,fontWeight:700,letterSpacing:-0.2}}>{step.num}</div>
                {i<2&&<div style={{width:2,flex:1,background:BDR,minHeight:24}}/>}
              </div>
              <div style={{paddingBottom:36,paddingTop:10}}>
                <div style={{fontFamily:SANS,fontSize:19,color:TXT,marginBottom:8,fontWeight:700,letterSpacing:-0.2}}>{step.title}</div>
                <div style={{fontFamily:SANS,fontSize:14,color:MUT,lineHeight:1.75}}>{step.body}</div>
              </div>
            </div>
          ))}
        </div>

        {/* CATEGORIES */}
        <div style={{marginBottom:56}}>
          <div style={{fontFamily:SANS,fontSize:13,fontWeight:600,color:MUT,marginBottom:12}}>Championships</div>
          <div style={{fontFamily:SANS,fontSize:28,color:TXT,marginBottom:8,fontWeight:700,letterSpacing:-0.5}}>Six categories. One for you.</div>
          <div style={{fontFamily:SANS,fontSize:14,color:MUT,lineHeight:1.7,marginBottom:24}}>
            Every player competes in one category, placed automatically. Bomb Squad is earned with your longest drive — there's a leaderboard for everyone.
          </div>
          <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:2,background:BDR,borderRadius:16,overflow:'hidden'}}>
            {CATEGORIES.map((cat,i)=>(
              <div key={i} style={{background:BG2,padding:'20px 22px'}}>
                <div style={{fontFamily:SANS,fontSize:17,color:TXT,marginBottom:4,fontWeight:700,letterSpacing:-0.2}}>{cat.label}</div>
                <div style={{fontFamily:SANS,fontSize:12,color:DIM}}>{cat.desc}</div>
              </div>
            ))}
          </div>
        </div>

        {/* CTA STRIP */}
        <div style={{background:'rgba(255,255,255,0.03)',border:'1px solid rgba(255,255,255,0.14)',padding:'40px 32px',textAlign:'center',marginBottom:56,borderRadius:16}}>
          <div style={{fontFamily:SANS,fontSize:'clamp(24px,4vw,36px)',color:TXT,lineHeight:1.1,marginBottom:12,fontWeight:700,letterSpacing:-0.5}}>
            Start building your record now
          </div>
          <div style={{fontFamily:SANS,fontSize:14,color:MUT,maxWidth:420,margin:'0 auto 24px',lineHeight:1.7}}>
            Register today, submit weekly, and be ready when the league opens with Tournament 1 in January 2027.
          </div>
          <button onClick={()=>router.push('/register')} style={{background:ORG,border:'none',color:'#000',fontFamily:SANS,fontWeight:700,fontSize:14,padding:'14px 36px',cursor:'pointer',borderRadius:8}}>
            Register free
          </button>
        </div>

        {/* FAQ */}
        <div style={{fontFamily:SANS,fontSize:28,color:TXT,marginBottom:20,fontWeight:700,letterSpacing:-0.5}}>FAQ</div>
        <div style={{display:'flex',flexDirection:'column',gap:8}}>
          {FAQS.map(({q,a},i)=>(
            <div key={i} style={{background:BG2,border:`1px solid ${openFaq===i?'rgba(255,0,144,0.25)':BDR}`,overflow:'hidden',borderRadius:16}}>
              <button onClick={()=>setOpenFaq(openFaq===i?null:i)} style={{width:'100%',background:'none',border:'none',padding:'16px 20px',display:'flex',justifyContent:'space-between',alignItems:'center',cursor:'pointer',gap:16}}>
                <span style={{fontFamily:SANS,fontSize:14,fontWeight:600,color:TXT,textAlign:'left'}}>{q}</span>
                <span style={{fontFamily:SANS,fontSize:18,color:ORG,flexShrink:0,transform:openFaq===i?'rotate(45deg)':'none',transition:'transform .2s'}}>+</span>
              </button>
              {openFaq===i&&<div style={{padding:'0 20px 18px',fontFamily:SANS,fontSize:13,color:MUT,lineHeight:1.75}}>{a}</div>}
            </div>
          ))}
        </div>

      </div>
    </SeoPage>
  )
}
