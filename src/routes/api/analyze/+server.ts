import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

type Site = { url:string; title:string; description:string; text:string; links:string[]; error?:string };
function safeUrl(raw:string) {
  const u = new URL(raw);
  if (!['http:','https:'].includes(u.protocol)) throw new Error('Only HTTP and HTTPS websites are supported.');
  if (['localhost','127.0.0.1','0.0.0.0'].includes(u.hostname) || u.hostname.endsWith('.local') || u.hostname === '::1') throw new Error('Private or local addresses are not supported.');
  return u;
}
async function inspect(raw:string):Promise<Site> {
  const u = safeUrl(raw);
  const response = await fetch(u, {redirect:'follow', signal:AbortSignal.timeout(12000), headers:{'user-agent':'CtrlEnterAI/0.1 (+https://ctrlenter.com)'}});
  if (!response.ok) throw new Error(`Could not read ${u.hostname} (HTTP ${response.status}).`);
  const html = (await response.text()).slice(0, 1_200_000);
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/<[^>]+>/g,' ').trim() || '';
  const description = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)?.[1] || html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i)?.[1] || '';
  const links = [...html.matchAll(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)].map(m=>{try{return new URL(m[1],u).href}catch{return ''}}).filter(x=>x.startsWith(u.origin)).slice(0,35);
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim().slice(0,10000);
  return {url:u.href,title,description,text,links};
}
export const POST:RequestHandler = async ({request}) => {
  try {
    const body = await request.json();
    const website = String(body.website||'');
    const industry = String(body.industry||'');
    const market = String(body.market||'');
    const email = String(body.email||'');
    if (!website || !industry || !email) return json({error:'Website, industry and email are required.'},{status:400});
    if (!/^\S+@\S+\.\S+$/.test(email)) return json({error:'Enter a valid email address.'},{status:400});
    const site = await inspect(website);
    const competitors:string[] = (Array.isArray(body.competitors)?body.competitors:[]).slice(0,3).map(String);
    const competitorSites:Site[] = [];
    for (const c of competitors) { try { competitorSites.push(await inspect(c)); } catch(e) { competitorSites.push({url:c,title:'Unavailable',description:'',text:'',links:[],error:e instanceof Error?e.message:'Could not inspect'}); } }
    const base = {createdAt:new Date().toISOString(),website:site.url,industry,market,email,source:'Public website inspection',site,competitors:competitorSites};
    if (!process.env.OPENAI_API_KEY) return json({...base,mode:'preview',notice:'Preview mode: add OPENAI_API_KEY to generate AI analysis. The website inspection is real; no AI findings or scores have been invented.',report:null});
    const prompt = `You are CtrlEnter AI Growth Intelligence, an evidence-led business growth analyst. Analyze this small business using only the supplied public website extracts. Never invent traffic, revenue, conversion rates, rankings, customer demographics or competitor facts. Separate direct observations from hypotheses. If no competitor sites were supplied, state competitor discovery is not available in this MVP and do not invent competitors. Return valid JSON only with keys: executiveSummary (string), positioning (array of {finding,evidence,confidence}), websiteDoctor (array of {issue,whyItMatters,recommendation,priority,evidence}), seoOpportunities (array of {topic,intent,why,priority}), geoOpportunities (array of {question,recommendedContent}), 30DayPlan (array of {week,actions}), limitations (array of strings). Be concise and practical. Industry: ${industry}. Target market: ${market}. Website data: ${JSON.stringify(site)}. Competitor data: ${JSON.stringify(competitorSites)}.`;
    const ai = await fetch('https://api.openai.com/v1/chat/completions',{method:'POST',headers:{authorization:`Bearer ${process.env.OPENAI_API_KEY}`,'content-type':'application/json'},body:JSON.stringify({model:process.env.OPENAI_MODEL||'gpt-4.1-mini',temperature:0.3,response_format:{type:'json_object'},messages:[{role:'system',content:'Produce evidence-based growth analysis. Never fabricate facts.'},{role:'user',content:prompt}]})});
    if (!ai.ok) return json({error:'AI analysis provider returned an error. Please try again later.'},{status:502});
    const result = await ai.json();
    const raw = result.choices?.[0]?.message?.content;
    let report; try { report = JSON.parse(raw); } catch { return json({error:'The analysis could not be formatted. Please retry.'},{status:502}); }
    return json({...base,mode:'ai',report});
  } catch(e) { return json({error:e instanceof Error?e.message:'Could not inspect this website.'},{status:400}); }
};