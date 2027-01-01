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
def preview(value):
 if value and not address(value):raise ValueError('Expected a Solana mint address')
 literal="'"+value+"'" if value else 'null'
 rows=query("update public.hostzero_public_v1 set preview_mint="+literal+",revision=revision+1,updated_at=clock_timestamp() where channel='official' and mint is null returning channel,mint,preview_mint,revision,updated_at")
 if not rows:raise RuntimeError('Live mint set. Refusing to replace it with a preview.')
 return rows[0]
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
 p.add_argument('--operate',action='store_true',help='Pin the verified official mint on the dedicated operator machine')
 p.add_argument('--preview',help='Display a labeled market test without official activation. Use clear to reset.')
 p.add_argument('--check',action='store_true',help='Use isolated QA channel')
 p.add_argument('--mint',help='Exact official mint, or clear')
 p.add_argument('--x',help='Account handle, or clear')
 a=p.parse_args()
 if a.operate:
  if a.check or a.preview or not a.mint or not address(a.mint):p.error('--operate requires an official --mint address')
  directory=Path(os.environ['LOCALAPPDATA'])/'HostZeroOperator'
  if not (directory/'address.txt').exists():p.error('No operator installed')
  if (directory/'paused').exists():p.error('Operator paused by owner')
 if a.preview:
  if a.check or a.x or a.mint:p.error('Use --preview separately')
  print(preview('' if a.preview=='clear' else a.preview));raise SystemExit
 result=publish('' if a.mint=='clear' else a.mint,'check' if a.check else 'official','' if a.x=='clear' else a.x)
 if a.operate and result['mint']==a.mint:
  tmp=directory/'pin.new'
  tmp.write_text(a.mint,encoding='ascii')
  tmp.replace(directory/'live-mint.txt')
 print(result)
