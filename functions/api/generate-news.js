export async function onRequestPost({ request, env }) {
  const headers = { "Cache-Control": "no-store", "Content-Type": "application/json; charset=utf-8" };
  const json = (data, status=200) => new Response(JSON.stringify(data), { status, headers });
  if (!env.OPENAI_API_KEY || !env.VANI_AI_ADMIN_TOKEN) return json({error:"Cloudflare में OPENAI_API_KEY और VANI_AI_ADMIN_TOKEN सेट करें।"},503);
  if (request.headers.get("X-Vani-Admin-Token") !== env.VANI_AI_ADMIN_TOKEN) return json({error:"Admin token गलत है।"},401);
  let p; try { p=await request.json(); } catch { return json({error:"अनुरोध पढ़ा नहीं जा सका।"},400); }
  const text=typeof p.text==="string"?p.text.trim():"", file=p.file;
  if(!text&&!file) return json({error:"प्रेस नोट का टेक्स्ट या PDF/फोटो दें।"},400);
  if(text.length>30000) return json({error:"टेक्स्ट 30,000 अक्षरों से छोटा रखें।"},413);
  const content=[];
  if(text) content.push({type:"input_text",text:"प्रेस नोट का टेक्स्ट:\n"+text});
  if(file){
    if(typeof file.data!=="string"||!file.data.startsWith("data:")||file.data.length>16000000) return json({error:"फाइल अमान्य है या 12 MB से बड़ी है।"},400);
    if(file.type==="application/pdf") content.push({type:"input_file",filename:file.name||"press-note.pdf",file_data:file.data});
    else if(["image/jpeg","image/png","image/webp"].includes(file.type)) content.push({type:"input_image",image_url:file.data,detail:"high"});
    else return json({error:"PDF, JPG, PNG और WEBP स्वीकार हैं। Word का टेक्स्ट कॉपी करके पेस्ट करें।"},415);
  }
  const prompt = "आप VANI NEWS, पिथौरागढ़ के वरिष्ठ हिंदी समाचार संपादक हैं। दिए गए प्रेस नोट के आधार पर संपादकीय ड्राफ्ट बनाएं। केवल स्रोत में मौजूद तथ्य लिखें; नाम, पद, तारीख, स्थान, संख्या या उद्धरण न गढ़ें। आरोप/दावे को संबंधित संस्था के हवाले से लिखें। अस्पष्ट जानकारी का अनुमान न लगाएं; warnings में बताएं। सरल देवनागरी हिंदी, तथ्यपरक गैर-क्लिकबेट शीर्षक, स्रोत छोटा हो तो खबर छोटी रखें। category केवल pithoragarh, uttarakhand, rajya, desh, rajniti, crime, khel, karobar, manoranjan, tech, videsh में से चुनें। 3-6 tags दें। केवल JSON लौटाएं: {\"title\":\"\",\"excerpt\":\"\",\"category\":\"pithoragarh\",\"tags\":[],\"body\":\"\",\"seoTitle\":\"\",\"seoDescription\":\"\",\"warnings\":[],\"sourceSummary\":\"\\"}";
  const response=await fetch("https://api.openai.com/v1/responses",{method:"POST",headers:{Authorization:"Bearer "+env.OPENAI_API_KEY,"Content-Type":"application/json"},body:JSON.stringify({model:env.OPENAI_MODEL||"gpt-4.1-mini",input:[{role:"user",content:[{type:"input_text",text:prompt},...content]}],text:{format:{type:"json_object"}}})});
  if(!response.ok) return json({error:"AI सेवा त्रुटि ("+response.status+")। "+(await response.text()).slice(0,350)},502);
  const result=await response.json(), output=result.output?.flatMap(x=>x.content||[]).find(x=>x.type==="output_text")?.text;
  if(!output) return json({error:"AI ने पढ़ने योग्य जवाब नहीं दिया।"},502);
  try { const story=JSON.parse(output); if(!story.title||!story.body) return json({error:"AI ड्राफ्ट अधूरा है।"},502); const allowed=["pithoragarh","uttarakhand","rajya","desh","rajniti","crime","khel","karobar","manoranjan","tech","videsh"]; if(!allowed.includes(story.category)) story.category="pithoragarh"; return json({story}); }
  catch { return json({error:"AI का जवाब JSON में नहीं था।"},502); }
}
export async function onRequestOptions(){return new Response(null,{status:204,headers:{"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type, X-Vani-Admin-Token"}});}
