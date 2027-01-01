from pathlib import Path
import argparse,subprocess,json,re,shutil,os
BASE=Path(__file__).resolve().parent
PROJECT='pogzvrauvophhmeqxhsj'
ALPHABET='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
def address(s):
 if not 32<=len(s)<=44 or any(c not in ALPHABET for c in s):return False
 n=0
 for ch in s:n=n*58+ALPHABET.index(ch)
 return (n.bit_length()+7)//8+len(s)-len(s.lstrip('1'))==32
def query(sql):
 cli=shutil.which('supabase') or next(Path(os.getenv('LOCALAPPDATA','/nonexistent')).glob('npm-cache/_npx/*/node_modules/@supabase/cli-windows-x64/bin/supabase.exe'),None)
 if not cli:raise RuntimeError('Sign in to the Supabase CLI to publish.')
 r=subprocess.run([str(cli),'db','query','--remote='+PROJECT,sql,'-o','json','--yes'],check=True,stdout=subprocess.PIPE,encoding='utf8')
 return json.loads(r.stdout)['rows']
def publish(value,channel='official',handle=None):
 if channel not in ['check','official']:raise ValueError('Unknown channel')
 if value and not address(value):raise ValueError('Expected a Solana mint address')
 if handle and not re.fullmatch('[A-Za-z0-9_]{1,15}',handle):raise ValueError('Invalid X handle')
 fields=[]
 if value is not None:fields.append("mint='"+value+"'" if value else "mint=null")
 if handle is not None:fields.append("handle='"+handle+"'" if handle else "handle=null")
 if not fields:raise ValueError("Nothing to change")
 return query("update public.hostzero_public_v1 set "+','.join(fields)+",revision=revision+1,updated_at=clock_timestamp() where channel='"+channel+"' returning channel,mint,handle,revision,updated_at")[0]
if __name__=='__main__':
 p=argparse.ArgumentParser()
 p.add_argument('--check',action='store_true',help='Use isolated QA channel')
 p.add_argument('--mint',help='Exact official mint, or clear')
 p.add_argument('--x',help='Account handle, or clear')
 a=p.parse_args()
 print(publish('' if a.mint=='clear' else a.mint,'check' if a.check else 'official','' if a.x=='clear' else a.x))
