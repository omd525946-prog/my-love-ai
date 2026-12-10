// Set these two values from your Supabase project settings.
const SUPABASE_URL = "https://dopafstvulnkywrjggrm.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_F3cb-2-5vZp3VQfKICqI3Q_7zXFCD8q";
const supabaseReady = window.supabase && SUPABASE_URL.startsWith("https://") && !SUPABASE_URL.includes("PASTE_") && !SUPABASE_ANON_KEY.includes("PASTE_");
const sb = supabaseReady ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

const $ = id => document.getElementById(id);
const chat = $("chat"), input = $("messageInput"), typing = $("typing");
let session = null, history = [], lastAnswer = "হ্যালো! কী জানতে চাও?", effects = true, activeTheme = "love";

const themeMap = [
  {key:"love", words:/ভালোবাসা|প্রেম|love|heart|যত্ন|মায়া/, label:"💗 ভালোবাসার আবহ", particles:["♡","♥","ღ","✧"]},
  {key:"rain", words:/বৃষ্টি|মেঘ|rain|বর্ষা/, label:"🌧️ বৃষ্টির আবহ", particles:["☂","💧","✦","❋"]},
  {key:"night", words:/রাত|চাঁদ|তারা|আকাশ|night|moon|star/, label:"🌙 রাতের আকাশ", particles:["✦","⋆","✧","☾","★"]},
  {key:"flower", words:/ফুল|বাগান|পাপড়ি|flower|rose/, label:"🌸 ফুলের আবহ", particles:["✿","❀","🌸","✧"]},
  {key:"game", words:/গেম|free fire|ফ্রি ফায়ার|game|gaming/, label:"🎮 Gaming Neon", particles:["✦","⚡","◇","▰"]},
  {key:"study", words:/পড়াশোনা|পড়|বই|স্কুল|পরীক্ষা|study|book/, label:"📚 Study Focus", particles:["✎","✦","▤","❖"]}
];
function detectTheme(text){return themeMap.find(t=>t.words.test(text)) || {key:"love",label:"✨ Soft Magic",particles:["✧","⋆","✦","♡"]};}
function makeParticles(theme=activeTheme){
  const t=themeMap.find(x=>x.key===theme) || {particles:["✧","⋆","✦","♡"]};
  const host=$("ambient");host.innerHTML="";if(!effects)return;
  for(let i=0;i<22;i++){const p=document.createElement("span");p.className="particle";p.textContent=t.particles[i%t.particles.length];p.style.setProperty("--x",Math.random()*100+"%");p.style.setProperty("--size",10+Math.random()*16+"px");p.style.setProperty("--duration",9+Math.random()*12+"s");p.style.setProperty("--delay",-Math.random()*16+"s");p.style.setProperty("--drift",(-45+Math.random()*90)+"px");host.appendChild(p);}
}
function applyTheme(theme){activeTheme=theme.key;document.body.dataset.theme=theme.key;$("themeName").textContent=theme.label;makeParticles(theme.key);}
function addBubble(text,who){const el=document.createElement("div");el.className="bubble "+who;el.textContent=text;chat.appendChild(el);chat.scrollTop=chat.scrollHeight;}
function showModal(id){$(id).hidden=false;}function closeModal(id){$(id).hidden=true;}
document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>closeModal(b.dataset.close)));
$("effectToggle").addEventListener("click",()=>{effects=!effects;$("effectToggle").textContent=effects?"✦ Effect On":"✧ Effect Off";makeParticles();});
$("clearBtn").addEventListener("click",()=>{chat.innerHTML="";history=[];addBubble("নতুন চ্যাট শুরু হলো। কী নিয়ে কথা বলতে চাও?","bot");applyTheme({key:"love",label:"💗 ভালোবাসার আবহ",particles:["♡","♥","ღ"]});});
function setLoggedIn(user){session=user;$("accountBtn").textContent=user?"লগআউট":"লগইন";$("statusText").textContent=user?`লগইন করা হয়েছে: ${user.email}`:"লগইন করলে AI চ্যাট চালু হবে";input.placeholder=user?"এখানে মেসেজ লিখো...":"আগে লগইন করো";$("memoryBtn").disabled=!user;}
async function refreshSession(){if(!sb){$("statusText").textContent="Supabase সেটআপ বাকি — README দেখো";return;}const {data}=await sb.auth.getSession();setLoggedIn(data.session?.user||null);sb.auth.onAuthStateChange((_event,s)=>setLoggedIn(s?.user||null));}
$("signUpBtn").addEventListener("click",async()=>{if(!sb)return $("authMessage").textContent="আগে public/app.js-এ Supabase URL ও anon key বসাও।";const email=$("email").value.trim(),password=$("password").value;if(password.length<8)return $("authMessage").textContent="পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হওয়া দরকার।";const {error}=await sb.auth.signUp({email,password});$("authMessage").textContent=error?error.message:"সাইন আপ অনুরোধ পাঠানো হয়েছে। ইমেইল যাচাই করতে হতে পারে।"});
$("signInBtn").addEventListener("click",async()=>{if(!sb)return $("authMessage").textContent="আগে public/app.js-এ Supabase URL ও anon key বসাও।";const {data,error}=await sb.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value});$("authMessage").textContent=error?error.message:"লগইন সফল হয়েছে।";if(data.session){setLoggedIn(data.user);closeModal("authModal");}});
$("accountBtn").addEventListener("click",async()=>{if(session&&sb){await sb.auth.signOut();setLoggedIn(null);return;}showModal("authModal");});
async function api(path,options={}){const {data}=await sb.auth.getSession();const token=data.session?.access_token;if(!token)throw new Error("আগে লগইন করো।");const response=await fetch(path,{...options,headers:{"Content-Type":"application/json","Authorization":"Bearer "+token,...options.headers}});const result=await response.json();if(!response.ok)throw new Error(result.error||"সার্ভারে সমস্যা হয়েছে।");return result;}
$("memoryBtn").addEventListener("click",async()=>{if(!session)return showModal("authModal");showModal("memoryModal");$("memoryMessage").textContent="";try{const r=await api("/api/memory");$("memoryText").value=r.memory||"";}catch(e){$("memoryMessage").textContent=e.message;}});
$("saveMemoryBtn").addEventListener("click",async()=>{try{await api("/api/memory",{method:"PUT",body:JSON.stringify({memory:$("memoryText").value})});$("memoryMessage").textContent="মেমোরি সংরক্ষণ হয়েছে।";}catch(e){$("memoryMessage").textContent=e.message;}});
async function sendMessage(text){const msg=(text||input.value).trim();if(!msg)return;if(!session||!sb){showModal("authModal");return;}addBubble(msg,"user");input.value="";const theme=detectTheme(msg);applyTheme(theme);history.push({role:"user",content:msg});typing.hidden=false;
try{const result=await api("/api/chat",{method:"POST",body:JSON.stringify({message:msg,history:history.slice(-10,-1)})});lastAnswer=result.answer;addBubble(lastAnswer,"bot");history.push({role:"assistant",content:lastAnswer});history=history.slice(-12);}catch(e){addBubble(e.message,"bot");}finally{typing.hidden=true;}}
$("chatForm").addEventListener("submit",e=>{e.preventDefault();sendMessage();});
document.querySelectorAll("[data-q]").forEach(b=>b.addEventListener("click",()=>sendMessage(b.dataset.q)));
$("listenBtn").addEventListener("click",()=>{if(!("speechSynthesis"in window))return alert("এই ব্রাউজারে ভয়েস নেই।");speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(lastAnswer);u.lang="bn-BD";speechSynthesis.speak(u);});
$("voiceBtn").addEventListener("click",()=>{const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR)return alert("এই ব্রাউজারে speech recognition নেই। কিবোর্ডের মাইক্রোফোন ব্যবহার করতে পারো।");const rec=new SR();rec.lang="bn-BD";rec.onresult=e=>{input.value=e.results[0][0].transcript;};rec.start();});
applyTheme({key:"love",label:"💗 ভালোবাসার আবহ",particles:["♡","♥","ღ","✧"]});refreshSession();
