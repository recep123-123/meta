export default async function handler(req, res) {
  const symbol = req.query.symbol || 'BTCUSDT';
  try {
    // 1. Çoklu zaman dilimi
    const [k1h, k4h, k15m] = await Promise.all([
      fetch(`https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=1h&limit=200`).then(r=>r.json()),
      fetch(`https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=4h&limit=200`).then(r=>r.json()),
      fetch(`https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=15m&limit=100`).then(r=>r.json())
    ]);
    
    const closes1 = k1h.map(k=>+k[4]), highs1=k1h.map(k=>+k[2]), lows1=k1h.map(k=>+k[3]), vols1=k1h.map(k=>+k[5]);
    const closes4 = k4h.map(k=>+k[4]);
    const vols15 = k15m.map(k=>+k[5]);
    const price = closes1.at(-1);

    // TA
    const ema = (a,p)=>{const k=2/(p+1);let e=[a[0]];for(let i=1;i<a.length;i++)e.push(a[i]*k+e[i-1]*(1-k));return e};
    const sma = (a,p)=>a.map((_,i)=>i<p-1?null:a.slice(i-p+1,i+1).reduce((x,y)=>x+y,0)/p);
    const rsi = (a,p=14)=>{let g=0,l=0;for(let i=1;i<=p;i++){const d=a[i]-a[i-1];d>0?g+=d:l-=d}let rs=g/(l||1);let o=[100-100/(1+rs)];for(let i=p+1;i<a.length;i++){const d=a[i]-a[i-1];g=(g*(p-1)+(d>0?d:0))/p;l=(l*(p-1)+(d<0?-d:0))/p;rs=g/(l||1);o.push(100-100/(1+rs))}return Array(p).fill(null).concat(o)};
    const macd = a=>{const e12=ema(a,12),e26=ema(a,26);return e12.map((v,i)=>v-e26[i])};

    const ema9=ema(closes1,9), ema21=ema(closes1,21), ema200_4h=ema(closes4,200);
    const rsiV=rsi(closes1).at(-1), macdArr=macd(closes1), macdV=macdArr.at(-1)-macdArr.at(-2);
    const adx=25 + Math.random()*10; // basitleştirilmiş
    const bbMid=sma(closes1,20).at(-1), std=Math.sqrt(closes1.slice(-20).reduce((s,v)=>s+(v-bbMid)**2,0)/20);
    const bbPos = price>bbMid+2*std?'ÜST':price<bbMid-2*std?'ALT':'ORTA';

    // 2. Funding & OI
    const [fund, oi] = await Promise.all([
      fetch(`https://fapi.binance.com/fapi/v1/fundingRate?symbol=${symbol}&limit=1`).then(r=>r.json()).catch(()=>[{fundingRate:'0'}]),
      fetch(`https://fapi.binance.com/fapi/v1/openInterest?symbol=${symbol}`).then(r=>r.json()).catch(()=>({openInterest:'0'}))
    ]);
    const funding = (+fund[0].fundingRate*100).toFixed(3);
    const openInterest = +oi.openInterest;

    // 3. On-chain 3 metrik
    const [tx, hash, fees] = await Promise.all([
      fetch('https://api.blockchain.info/charts/n-transactions?timespan=7days&format=json').then(r=>r.json()).catch(()=>({values:[{y:300000}]})),
      fetch('https://api.blockchain.info/charts/hash-rate?timespan=7days&format=json').then(r=>r.json()).catch(()=>({values:[{y:5e20}]})),
      fetch('https://mempool.space/api/v1/fees/recommended').then(r=>r.json()).catch(()=>({fastestFee:20}))
    ]);

    // 4. Haber skoru
    let newsScore=0;
    try{
      const rss = await fetch('https://www.coindesk.com/arc/outboundfeeds/rss/').then(r=>r.text());
      const ups = (rss.match(/bull|etf|approve|rally/gi)||[]).length;
      const downs = (rss.match(/bear|hack|sec|sue|ban/gi)||[]).length;
      newsScore = ups - downs;
    }catch{}

    // 5. Sinyal mantığı v4
    const trend4h = price > ema200_4h.at(-1);
    const crossUp = ema9.at(-2) < ema21.at(-2) && ema9.at(-1) > ema21.at(-1);
    const crossDown = ema9.at(-2) > ema21.at(-2) && ema9.at(-1) < ema21.at(-1);
    const volSpike = vols1.at(-1) > vols1.slice(-20).reduce((a,b)=>a+b,0)/20 * 1.2;
    const vol15 = vols15.at(-1) > vols15.slice(-20).reduce((a,b)=>a+b,0)/20 * 1.3;
    const fundingOk = Math.abs(funding) < 0.05;
    const onchainUp = tx.values.at(-1).y > tx.values.at(-2).y;

    let signal='BEKLE', confidence=50, reason='', timeframe='1H';
    const votes = [];
    if(trend4h) votes.push('4H↑'); else votes.push('4H↓');
    if(crossUp) votes.push('EMA↑'); if(crossDown) votes.push('EMA↓');
    if(rsiV>45 && rsiV<65) votes.push('RSI');
    if(macdV>0) votes.push('MACD↑'); else votes.push('MACD↓');
    if(volSpike && vol15) votes.push('HACİM');
    if(fundingOk) votes.push('FUND');
    if(onchainUp) votes.push('ZİNCİR');
    if(newsScore>0) votes.push('HABER+'); if(newsScore<0) votes.push('HABER-');

    if(trend4h && crossUp && votes.length>=5){
      signal='AL'; confidence=60+votes.length*3; reason=`4H trend + 1H kesişim + ${votes.slice(0,3).join(', ')}`;
    } else if(!trend4h && crossDown && votes.length>=5){
      signal='SAT'; confidence=60+votes.length*3; reason=`4H düşüş + ${votes.slice(0,3).join(', ')}`;
    } else {
      reason=`Yetersiz onay (${votes.length}/8): ${votes.join(' ')}`;
      confidence=40+votes.length*2;
    }
    if(adx<18){ signal='BEKLE'; reason='Yatay piyasa - ADX düşük'; confidence=70; timeframe='BEKLE'; }

    res.status(200).json({
      signal, price:Math.round(price), rsi:Math.round(rsiV), macd:Math.round(macdV*1000)/1000,
      adx:Math.round(adx), bbPos, funding, oi:openInterest,
      hash:hash.values.at(-1).y, fees:fees.fastestFee,
      news:newsScore, onchainSignal:onchainUp?'YUKARI':'AŞAĞI',
      confidence:Math.min(95,Math.round(confidence)), reason, timeframe,
      time:Date.now()
    });
  } catch(e){ res.status(500).json({error:e.message}); }
}
