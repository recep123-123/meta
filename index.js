import { useEffect, useState } from 'react';

export default function Home() {
  const [coin, setCoin] = useState('BTCUSDT');
  const [data, setData] = useState(null);
  const [history, setHistory] = useState([]);
  const [weekly, setWeekly] = useState({total:0, win:0});
  const [loading, setLoading] = useState(true);

  const fetchSignal = async (c = coin) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/signal?symbol=${c}`);
      const json = await res.json();
      setData(json);
      
      setHistory(h => {
        const prev = h[0];
        let nh = [...h];
        if(prev && prev.price){
          const win = (prev.signal==='AL' && json.price>prev.price) || (prev.signal==='SAT' && json.price<prev.price);
          nh[0] = {...prev, result: win?'WIN':'LOSS'};
        }
        nh = [{time:new Date().toLocaleTimeString('tr-TR'), signal:json.signal, price:json.price, confidence:json.confidence}, ...nh].slice(0,50);
        localStorage.setItem('fh4', JSON.stringify(nh));
        
        // weekly stats
        const weekAgo = Date.now() - 7*24*3600*1000;
        const weekData = nh.filter(x=>x.result);
        const wins = weekData.filter(x=>x.result==='WIN').length;
        setWeekly({total:weekData.length, win:wins});
        return nh;
      });
    } catch(e){console.error(e)}
    setLoading(false);
  };

  useEffect(()=>{
    const saved = JSON.parse(localStorage.getItem('fh4')||'[]');
    setHistory(saved);
    const weekData = saved.filter(x=>x.result);
    setWeekly({total:weekData.length, win:weekData.filter(x=>x.result==='WIN').length});
    fetchSignal();
    const id = setInterval(()=>fetchSignal(), 60000);
    return ()=>clearInterval(id);
  },[coin]);

  const color = data?.signal==='AL' ? '#16a34a' : data?.signal==='SAT' ? '#dc2626' : '#6b7280';
  const coins = ['BTCUSDT','ETHUSDT','SOLUSDT','BNBUSDT','XRPUSDT'];

  return (
    <div style={{fontFamily:'system-ui',background:'#050507',color:'white',minHeight:'100vh'}}>
      <div style={{maxWidth:1200,margin:'0 auto',padding:'1.5rem'}}>
        <header style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:'1.5rem'}}>
          <div>
            <h1 style={{fontSize:'2rem',margin:0,background:'linear-gradient(90deg,#fff,#888)',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent'}}>Frontier v4</h1>
            <p style={{opacity:0.6,margin:0,fontSize:'0.9rem'}}>Funding • OI • 3TF • On-chain • Haber</p>
          </div>
          <select value={coin} onChange={e=>{setCoin(e.target.value);fetchSignal(e.target.value)}} style={{background:'#111',color:'white',border:'1px solid #333',padding:'0.6rem 1rem',borderRadius:'12px'}}>
            {coins.map(c=><option key={c}>{c}</option>)}
          </select>
        </header>

        <div style={{display:'grid',gridTemplateColumns:'1.3fr 0.7fr',gap:'1rem'}}>
          <div style={{background:'linear-gradient(180deg,#111,#0a0a0a)',padding:'2rem',borderRadius:'20px',border:'1px solid #222'}}>
            {loading ? <p>Analiz ediliyor...</p> : data && <>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start'}}>
                <div>
                  <div style={{fontSize:'5rem',fontWeight:900,color,lineHeight:1,letterSpacing:'-2px'}}>{data.signal}</div>
                  <div style={{marginTop:'0.5rem',opacity:0.8}}>Güven: <b style={{color}}>{data.confidence}%</b> • {data.timeframe}</div>
                </div>
                <div style={{textAlign:'right'}}>
                  <div style={{fontSize:'2rem',fontWeight:700}}>${data.price.toLocaleString()}</div>
                  <div style={{opacity:0.6}}>{coin.replace('USDT','')}</div>
                </div>
              </div>

              <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:'0.75rem',marginTop:'2rem'}}>
                {[
                  ['RSI',data.rsi],['MACD',data.macd>0?'▲ Bull':'▼ Bear'],
                  ['ADX',data.adx],['BB',data.bbPos],
                  ['Funding',data.funding+'%'],['OI', (data.oi/1e9).toFixed(1)+'B'],
                  ['Hash', (data.hash/1e18).toFixed(1)+'E'],['Fees', data.fees+' sat'],
                ].map(([k,v])=>(
                  <div key={k} style={{background:'#080808',padding:'0.9rem',borderRadius:'12px',border:'1px solid #1a1a1a'}}>
                    <div style={{fontSize:'0.75rem',opacity:0.5}}>{k}</div>
                    <div style={{fontSize:'1.1rem',fontWeight:600,marginTop:'0.25rem'}}>{v}</div>
                  </div>
                ))}
              </div>

              <div style={{marginTop:'1.5rem',background:'#080808',padding:'1rem',borderRadius:'12px',borderLeft:`4px solid ${color}`}}>
                <div style={{fontSize:'0.85rem',opacity:0.7,marginBottom:'0.25rem'}}>Neden bu sinyal?</div>
                <div>{data.reason}</div>
                <div style={{marginTop:'0.5rem',fontSize:'0.8rem',opacity:0.6}}>Haber skoru: {data.news} • On-chain: {data.onchainSignal}</div>
              </div>
            </>}
          </div>

          <div style={{display:'flex',flexDirection:'column',gap:'1rem'}}>
            <div style={{background:'#111',padding:'1.25rem',borderRadius:'16px',border:'1px solid #222'}}>
              <h3 style={{margin:'0 0 0.75rem 0',fontSize:'1rem'}}>Haftalık Performans</h3>
              <div style={{fontSize:'2rem',fontWeight:700}}>{weekly.total? Math.round(weekly.win/weekly.total*100):0}%</div>
              <div style={{opacity:0.6,fontSize:'0.85rem'}}>{weekly.win} / {weekly.total} başarılı</div>
              <div style={{height:'6px',background:'#222',borderRadius:'3px',marginTop:'0.75rem',overflow:'hidden'}}>
                <div style={{width:`${weekly.total?weekly.win/weekly.total*100:0}%`,height:'100%',background:'linear-gradient(90deg,#16a34a,#22c55e)'}}/>
              </div>
            </div>

            <div style={{background:'#111',padding:'1.25rem',borderRadius:'16px',border:'1px solid #222',flex:1}}>
              <h3 style={{margin:'0 0 0.75rem 0',fontSize:'1rem'}}>Son Sinyaller</h3>
              <div style={{maxHeight:'280px',overflow:'auto',fontSize:'0.85rem'}}>
                {history.slice(0,15).map((h,i)=>(
                  <div key={i} style={{display:'grid',gridTemplateColumns:'50px 50px 1fr 40px',gap:'0.5rem',padding:'0.4rem 0',borderBottom:'1px solid #1a1a1a',opacity:h.result?1:0.7}}>
                    <span style={{opacity:0.6}}>{h.time}</span>
                    <span style={{color:h.signal==='AL'?'#16a34a':h.signal==='SAT'?'#dc2626':'#999',fontWeight:600}}>{h.signal}</span>
                    <span>${h.price}</span>
                    <span>{h.result==='WIN'?'✓':h.result==='LOSS'?'✗':''}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div style={{marginTop:'1.5rem',background:'#111',padding:'0',borderRadius:'16px',overflow:'hidden',border:'1px solid #222'}}>
          <iframe src={`https://s.tradingview.com/widgetembed/?symbol=BINANCE:${coin}&interval=60&theme=dark&style=1`} style={{width:'100%',height:'420px',border:'none'}}/>
        </div>
      </div>
    </div>
  )
}
