import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';

type Site = { url:string; title:string; description:string; text:string; links:string[]; error?:string };
const MAX_HTML_BYTES = 1_000_000;
const MAX_REDIRECTS = 3;
const REQUEST_TIMEOUT_MS = 10_000;
const rateLimits = new Map<string, { count:number; reset:number }>();

function ipv4IsPublic(ip:string):boolean {
  const p = ip.split('.').map(Number);
  if (p.length !== 4 || p.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const [a,b] = p;
  return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0) || (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19 || b === 51)) ||
    (a === 203 && b === 0));
}
function ipv6IsPublic(ip:string):boolean {
  const value = ip.toLowerCase().split('%')[0];
  if (value === '::' || value === '::1' || value.startsWith('fe8') ||
      value.startsWith('fe9') || value.startsWith('fea') || value.startsWith('feb') ||
      value.startsWith('fc') || value.startsWith('fd') || value.startsWith('ff')) return false;
  if (value.startsWith('::ffff:')) {
    const mapped = value.slice(7);
    if (isIP(mapped) === 4) return ipv4IsPublic(mapped);
    return false;
  }
  // Only globally routable unicast IPv6 is accepted.
  return value.startsWith('2') || value.startsWith('3');
}
function isPublicAddress(address:string):boolean {
  const family = isIP(address);
  if (family === 4) return ipv4IsPublic(address);
  if (family === 6) return ipv6IsPublic(address);
  return false;
}
async function safeUrl(raw:string):Promise<URL> {
  let u:URL;
  try { u = new URL(raw); } catch { throw new Error('Enter a valid website URL including https://.'); }
  if (!['http:','https:'].includes(u.protocol)) throw new Error('Only HTTP and HTTPS websites are supported.');
  if (u.username || u.password) throw new Error('URLs containing credentials are not supported.');
  if (!u.hostname || u.hostname.endsWith('.') || u.hostname === 'localhost' || u.hostname.endsWith('.localhost') || u.hostname.endsWith('.local')) {
    throw new Error('Private or local addresses are not supported.');
  }
  const hostname = u.hostname.replace(/^\[|\]$/g,'');
  if (isIP(hostname)) {
    if (!isPublicAddress(hostname)) throw new Error('Private or reserved IP addresses are not supported.');
  } else {
    let records;
    try { records = await lookup(hostname, {all:true, verbatim:true}); }
    catch { throw new Error('The website hostname could not be resolved.'); }
    if (!records.length || records.some(record => !isPublicAddress(record.address))) {
      throw new Error('The website resolves to a private or reserved IP address and cannot be inspected.');
    }
  }
  u.hash = '';
  return u;
}
function requestOnce(url:URL):Promise<{status:number; headers:import('node:http').IncomingHttpHeaders; body:string}> {
  return new Promise(async (resolve,reject) => {
    const hostname = url.hostname.replace(/^\[|\]$/g,'');
    const requestFn = url.protocol === 'https:' ? httpsRequest : httpRequest;
    const options: import('node:https').RequestOptions = {
      protocol:url.protocol, hostname, port:url.port || undefined, path:url.pathname + url.search,
      method:'GET', headers:{'user-agent':'CtrlEnterAI/0.2 (+https://ctrlenter.com)','accept':'text/html,application/xhtml+xml'},
      timeout:REQUEST_TIMEOUT_MS,
      lookup: (host:string, opts: any, callback:any) => {
        lookup(host, {all:true,verbatim:true}).then(records => {
          if (!records.length || records.some(record => !isPublicAddress(record.address))) {
            callback(new Error('Unsafe network destination.'));
            return;
          }
          if (opts?.all) callback(null, records);
          else callback(null, records[0].address, records[0].family);
        }).catch(() => callback(new Error('Hostname resolution failed.')));
      }
    };
    const req = requestFn(options, response => {
      const status = response.statusCode || 0;
      const chunks:Buffer[] = [];
      let size = 0;
      response.on('data', (chunk:Buffer) => {
        size += chunk.length;
        if (size > MAX_HTML_BYTES) {
          req.destroy(new Error('The website response is too large to inspect.'));
          return;
        }
        chunks.push(chunk);
      });
      response.on('end', () => resolve({status,headers:response.headers,body:Buffer.concat(chunks).toString('utf8')}));
      response.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('The website took too long to respond.')));
    req.on('error', reject);
    req.end();
  });
}
async function fetchPublicHtml(start:URL):Promise<{url:URL;html:string}> {
  let current = start;
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
    // Re-validate every redirect destination and pin DNS validation to the request lookup.
    const result = await requestOnce(current);
    if ([301,302,303,307,308].includes(result.status)) {
      const location = result.headers.location;
      if (!location) throw new Error('The website returned an invalid redirect.');
      if (redirects === MAX_REDIRECTS) throw new Error('The website redirected too many times.');
      current = await safeUrl(new URL(location,current).href);
      continue;
    }
    if (result.status < 200 || result.status >= 300) throw new Error(`Could not read ${current.hostname} (HTTP ${result.status}).`);
    const type = String(result.headers['content-type'] || '').toLowerCase();
    if (type && !type.includes('text/html') && !type.includes('application/xhtml+xml')) {
      throw new Error('The supplied URL does not return an HTML webpage.');
    }
    return {url:current,html:result.body};
  }
  throw new Error('Could not safely reach this website.');
}
async function inspect(raw:string):Promise<Site> {
  const u = await safeUrl(raw);
  const {url,html} = await fetchPublicHtml(u);
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/<[^>]+>/g,' ').trim() || '';
  const description = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)?.[1] || html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i)?.[1] || '';
  const links = [...html.matchAll(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)].map(m=>{try{return new URL(m[1],url).href}catch{return ''}}).filter(x=>{try{return new URL(x).origin===url.origin}catch{return false}}).slice(0,35);
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim().slice(0,10000);
  return {url:url.href,title,description,text,links};
}
function checkRateLimit(key:string):boolean {
  const now = Date.now();
  const current = rateLimits.get(key);
  if (!current || current.reset <= now) {
    rateLimits.set(key,{count:1,reset:now+60_000});
    return true;
  }
  if (current.count >= 5) return false;
  current.count++;
  return true;
}
export const POST:RequestHandler = async ({request,getClientAddress}) => {
  try {
    const length = Number(request.headers.get('content-length') || 0);
    if (length > 16_000) return json({error:'Request is too large.'},{status:413});
    if (!checkRateLimit(getClientAddress())) return json({error:'Too many requests. Please wait a minute and try again.'},{status:429});
    const body = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) return json({error:'Invalid request body.'},{status:400});
    const website = typeof body.website === 'string' ? body.website.trim() : '';
    const industry = typeof body.industry === 'string' ? body.industry.trim() : '';
    const market = typeof body.market === 'string' ? body.market.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    if (!website || !industry || !email) return json({error:'Website, industry and email are required.'},{status:400});
    if (website.length > 2048 || industry.length > 120 || market.length > 160 || email.length > 254) return json({error:'One or more fields exceed the allowed length.'},{status:400});
    if (!/^https?:\/\//i.test(website)) return json({error:'Enter a complete website URL beginning with https:// or http://.'},{status:400});
    if (!/^\S+@\S+\.\S+$/.test(email)) return json({error:'Enter a valid email address.'},{status:400});
    const competitorsRaw = Array.isArray(body.competitors) ? body.competitors : [];
    if (competitorsRaw.length > 3 || competitorsRaw.some((value:unknown) => typeof value !== 'string' || value.length > 2048)) {
      return json({error:'Add no more than three valid competitor URLs.'},{status:400});
    }
    const site = await inspect(website);
    const competitors:string[] = competitorsRaw.map((value:string) => value.trim()).filter(Boolean);
    const competitorSites:Site[] = [];
    for (const c of competitors) {
      try { competitorSites.push(await inspect(c)); }
      catch(e) { competitorSites.push({url:c,title:'Unavailable',description:'',text:'',links:[],error:e instanceof Error?e.message:'Could not inspect'}); }
    }
    const base = {createdAt:new Date().toISOString(),website:site.url,industry,market,email,source:'Public website inspection',site,competitors:competitorSites};
    if (!process.env.OPENAI_API_KEY) return json({...base,mode:'preview',notice:'Preview mode: add OPENAI_API_KEY to generate AI analysis. The website inspection is real; no AI findings or scores have been invented.',report:null});
    const prompt = `You are CtrlEnter AI Growth Intelligence, an evidence-led business growth analyst. Analyze this small business using only the supplied public website extracts. Never invent traffic, revenue, conversion rates, rankings, customer demographics or competitor facts. Separate direct observations from hypotheses. If no competitor sites were supplied, state competitor discovery is not available in this MVP and do not invent competitors. Return valid JSON only with keys: executiveSummary (string), positioning (array of {finding,evidence,confidence}), websiteDoctor (array of {issue,whyItMatters,recommendation,priority,evidence}), seoOpportunities (array of {topic,intent,why,priority}), geoOpportunities (array of {question,recommendedContent}), 30DayPlan (array of {week,actions}), limitations (array of strings). Be concise and practical. Industry: ${industry}. Target market: ${market}. Website data: ${JSON.stringify(site)}. Competitor data: ${JSON.stringify(competitorSites)}.`;
    const ai = await fetch('https://api.openai.com/v1/chat/completions',{method:'POST',headers:{authorization:`Bearer ${process.env.OPENAI_API_KEY}`,'content-type':'application/json'},body:JSON.stringify({model:process.env.OPENAI_MODEL||'gpt-4.1-mini',temperature:0.3,response_format:{type:'json_object'},messages:[{role:'system',content:'Produce evidence-based growth analysis. Never fabricate facts.'},{role:'user',content:prompt}]},signal:AbortSignal.timeout(20_000)});
    if (!ai.ok) return json({error:'AI analysis provider returned an error. Please try again later.'},{status:502});
    const result = await ai.json();
    const raw = result.choices?.[0]?.message?.content;
    let report; try { report = JSON.parse(raw); } catch { return json({error:'The analysis could not be formatted. Please retry.'},{status:502}); }
    return json({...base,mode:'ai',report});
  } catch(e) {
    const message = e instanceof Error ? e.message : 'Could not inspect this website.';
    const status = /too large/i.test(message) ? 413 : /too long|timeout/i.test(message) ? 504 : 400;
    return json({error:message},{status});
  }
};
