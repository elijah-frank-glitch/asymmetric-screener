"""Cache input files for the study, never part of the public site. Python 3.12."""
import os,sys,json,subprocess,hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
RAW=ROOT/'data/backtest/raw'
RAW.mkdir(parents=True,exist_ok=True)
HF='https://huggingface.co/datasets/'
repo='syncster-data/economic-data'
rev='10990903244941e14a354db9882057f32968a2a7'
cn='https://huggingface.co/datasets/joshuaxql/qlib_data/resolve/ee0fa6b2299cb5e927d2df491888c84f6c9c027a'
ind='https://huggingface.co/datasets/tejhq/indian-markets/resolve/8b4159592443c6773da8aa602d93e8ba9bf046a6'
fin='https://raw.githubusercontent.com/PhdSatyam/Phddata/51a6909436220536e7aedf91bcf1d3624b80776c'
def verify(path,expected):
    if not expected:return
    with path.open('rb') as f:
        actual=hashlib.file_digest(f,'sha256').hexdigest()
    if actual!=expected:raise IOError('Diferencia de versión o archivo corrupto: '+path.name)
def cache(name,url,digest=None):
    dest=RAW/name
    if not dest.exists():
        if '--fetch' not in sys.argv:raise FileNotFoundError(name)
        temp=RAW/(name+'.part')
        args=['curl','-fLsS','--retry','4','--proto','=https','--proto-redir','=https']
        if 'www.sec.gov' in url:
            agent=os.environ.get('SEC_USER_AGENT')
            if not agent:raise RuntimeError('Define SEC_USER_AGENT con nombre y contacto al descargar directamente de la SEC.')
            args+=['-A',agent]
        subprocess.run(args+[url,'-o',str(temp)],check=True)
        verify(temp,digest)
        os.replace(temp,dest)
    verify(dest,digest)
    return dest
index=cache("filings-index.json",f"https://huggingface.co/api/datasets/{repo}/tree/{rev}/sec/submissions/filings?limit=1000")
parts=json.loads(index.read_text(encoding='utf8'))
assert len(parts)==92
for part in parts:
    p=part['path']
    assert p.startswith('sec/submissions/filings/part-') and p.endswith('.parquet')
    cache('filing-'+p[-13:],f"{HF}{repo}/resolve/{rev}/{p}",part['lfs']['oid'])
manifest=cache('manifest.json',cn+'/manifest.json','ec3c450ce17555a89cb657d3b80c5af12e196a75430864917b2cc63ae6965eba')
cache('cn_data.zip',cn+'/cn_data.zip',json.loads(manifest.read_text(encoding='utf8'))['archive']['sha256'])
cache('fin_core_wide.csv.gz',fin+'/downloads/fin_core_wide.csv.gz','800538a65cdd600d4bb0b41a85650c3f6e3f09ac3ad7f2949ab5927e4354a8ab')
for y in range(2010,2027):
    cache(f'nse{y}.parquet',f'{ind}/prices_adjusted/nse_{y}.parquet')
cache('ecb-fx.zip','https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.zip')
cache('tickers.json','https://www.sec.gov/files/company_tickers_exchange.json')
print("SEC, CN, IN, ECB disponibles. Conservar el mapa de símbolos y el histórico mensual del corte usado.")
