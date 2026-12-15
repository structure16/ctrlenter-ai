<script lang="ts">
  let website = $state('');
  let industry = $state('');
  let market = $state('United States');
  let email = $state('');
  let competitors = $state('');
  let busy = $state(false);
  let error = $state('');
  async function submit() {
    error = '';
    if (!website || !industry || !email) { error = 'Please complete the required fields.'; return; }
    busy = true;
    try {
      const res = await fetch('/api/analyze', { method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify({website, industry, market, email, competitors: competitors.split('\n').map(x=>x.trim()).filter(Boolean)}) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Analysis failed.');
      sessionStorage.setItem('ctrlenter-report', JSON.stringify(data));
      location.href = '/report';
    } catch (e) { error = e instanceof Error ? e.message : 'Could not create report.'; }
    finally { busy = false; }
  }
</script>
<svelte:head><meta name="description" content="Understand your competitors, sharpen your positioning and uncover practical website growth opportunities."/></svelte:head>
<div class="shell">
  <nav><a class="brand" href="/">ctrl<span>enter</span><i>AI</i></a><div class="navright"><span>Growth Intelligence</span><a href="#how">How it works</a></div></nav>
  <main>
    <section class="hero"><div class="eyebrow"><b></b> BUSINESS GROWTH, MADE CLEAR</div><h1>Your next growth<br/><em>opportunities.</em></h1><p class="lead">Enter your website. Get a clearer view of your competitors, brand positioning and the changes that could help your business grow.</p><div class="proof"><span>✦ Competitor intelligence</span><span>✦ Website doctor</span><span>✦ SEO + GEO opportunities</span></div></section>
    <section class="panel" id="start"><div class="paneltop"><div><div class="step">START YOUR ANALYSIS</div><h2>Tell us about your business.</h2><p>Start with your website. We’ll take it from there.</p></div><div class="urlicon">↗</div></div>
      <form onsubmit={(e)=>{e.preventDefault();submit();}}>
        <label>Website URL <small>REQUIRED</small><input bind:value={website} type="url" placeholder="https://yourwebsite.com" required /></label>
        <div class="twocol"><label>Industry<select bind:value={industry} required><option value="">Select your industry</option><option>Professional services</option><option>Home services</option><option>Health and wellness</option><option>Education and coaching</option><option>Hospitality</option><option>Retail</option><option>Creative services</option><option>Other</option></select></label><label>Target market<select bind:value={market}><option>United States</option><option>United Kingdom</option><option>Global</option><option>Germany</option><option>Türkiye</option><option>Other</option></select></label></div>
        <label>Competitor websites <small>OPTIONAL · ONE URL PER LINE · UP TO 3</small><textarea bind:value={competitors} rows="3" placeholder="https://competitor-one.com&#10;https://competitor-two.com"></textarea><p class="hint">Add competitors you already know. Automatic competitor discovery is not part of this MVP.</p></label>
        <label>Email address <small>REQUIRED</small><input bind:value={email} type="email" placeholder="you@business.com" required /></label>
        {#if error}<div class="error">{error}</div>{/if}
        <button disabled={busy}>{busy ? 'Analyzing website…' : 'Analyze my website'} <span>→</span></button>
        <p class="privacy">No meeting. No sales call. Reports require human review before paid delivery.</p>
      </form>
    </section>
    <section class="how" id="how"><div class="step">A SIMPLE PROCESS</div><h2>From one URL to a clearer plan.</h2><div class="steps"><article><b>01</b><h3>We inspect</h3><p>Your public website content and the competitor URLs you provide are collected.</p></article><article><b>02</b><h3>AI analyzes</h3><p>Focused analysis covers positioning, conversion and content opportunities.</p></article><article><b>03</b><h3>We review</h3><p>Findings are checked before a professional report is delivered.</p></article></div></section>
  </main>
  <footer><a class="brand" href="/">ctrl<span>enter</span><i>AI</i></a><span>Growth Intelligence for ambitious small businesses.</span><span>© 2026 CtrlEnter AI</span></footer>
</div>
<style>
:global(*){box-sizing:border-box}:global(body){margin:0;background:#0b1020;color:#f4f6ff;font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}:global(a){color:inherit;text-decoration:none}.shell{max-width:1160px;margin:auto;padding:0 32px}nav,footer{height:82px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #222b40}.brand{font-size:24px;font-weight:800;letter-spacing:-1.5px}.brand span{color:#8b9cff}.brand i{font-style:normal;font-size:10px;letter-spacing:1px;background:#28345c;color:#b8c5ff;padding:4px 6px;border-radius:5px;margin-left:7px;vertical-align:middle}.navright{display:flex;gap:28px;color:#a7b0c7;font-size:13px}.navright span{color:#e1e6f7}.hero{padding:88px 0 50px;max-width:760px}.eyebrow,.step{font-size:10px;letter-spacing:2px;font-weight:800;color:#9aa9d8}.eyebrow{display:flex;align-items:center;gap:9px}.eyebrow b{width:7px;height:7px;background:#8d9fff;border-radius:50%;box-shadow:0 0 15px #8d9fff}h1{font-size:clamp(52px,7vw,82px);line-height:.99;letter-spacing:-5px;margin:24px 0 22px;font-weight:750}h1 em{font-style:normal;color:#94a5ff}.lead{font-size:18px;line-height:1.65;color:#aeb8ce;max-width:650px}.proof{display:flex;gap:22px;flex-wrap:wrap;margin-top:30px;color:#cbd3e7;font-size:12px}.panel{background:#121a2d;border:1px solid #2a3550;border-radius:18px;padding:34px;max-width:760px;box-shadow:0 25px 90px #0003}.paneltop{display:flex;justify-content:space-between;margin-bottom:28px}.panel h2,.how h2{font-size:27px;letter-spacing:-.8px;margin:10px 0 7px}.paneltop p{color:#9da9c1;font-size:13px;margin:0}.urlicon{width:42px;height:42px;border-radius:12px;background:#202c4b;color:#aab8ff;display:grid;place-items:center;font-size:22px}form{display:grid;gap:18px}label{display:grid;gap:8px;font-size:13px;font-weight:650;color:#e4e9f7}label small{font-size:9px;color:#7887a8;letter-spacing:1px;font-weight:700}input,select,textarea{width:100%;background:#0c1425;border:1px solid #2b3853;border-radius:9px;padding:14px;color:#f3f5ff;font:inherit;font-size:14px;outline:none}input:focus,select:focus,textarea:focus{border-color:#899aff;box-shadow:0 0 0 3px #899aff20}input::placeholder,textarea::placeholder{color:#66738f}.twocol{display:grid;grid-template-columns:1fr 1fr;gap:16px}textarea{resize:vertical;line-height:1.5}.hint{font-size:11px;color:#7e8ba7;margin:0;font-weight:400}.error{background:#421e2b;color:#ffb8c6;padding:11px;border-radius:8px;font-size:12px}button{border:0;border-radius:9px;background:#9aa9ff;color:#0c1425;padding:16px 19px;font-size:14px;font-weight:800;cursor:pointer;text-align:left;display:flex;justify-content:space-between;align-items:center}button:hover{background:#b3beff}button:disabled{opacity:.6;cursor:wait}.privacy{text-align:center;color:#76839f;font-size:10px;margin:0}.how{padding:100px 0 90px}.how h2{font-size:32px;margin:13px 0 30px}.steps{display:grid;grid-template-columns:repeat(3,1fr);gap:20px}.steps article{padding:24px;border:1px solid #26324b;border-radius:13px;background:#10182a}.steps b{color:#9aa9ff;font-size:12px}.steps h3{font-size:16px;margin:17px 0 8px}.steps p{font-size:13px;line-height:1.6;color:#98a5be;margin:0}footer{border-top:1px solid #222b40;border-bottom:0;color:#8290aa;font-size:11px;height:90px}footer .brand{color:#fff;font-size:19px}@media(max-width:650px){.shell{padding:0 18px}nav{height:68px}.navright{gap:12px}.navright span{display:none}.hero{padding:65px 0 35px}h1{letter-spacing:-3px}.lead{font-size:16px}.proof{gap:12px}.panel{padding:22px 17px}.twocol,.steps{grid-template-columns:1fr}.how{padding:70px 0}footer{height:auto;padding:24px 0;gap:12px;flex-wrap:wrap}footer span:nth-child(2){order:3;width:100%}}
</style>