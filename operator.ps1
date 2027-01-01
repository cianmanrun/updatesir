param([ValidateSet('setup','start','status','backup','restore','check','stop')][string]$Mode='status')
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
Add-Type -AssemblyName System.Security
Add-Type -AssemblyName System.Windows.Forms
$dir=Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'HostZeroOperator'
$keyPath=Join-Path $dir 'wallet.dpapi'
$pubPath=Join-Path $dir 'address.txt'
$block=Join-Path $dir 'paused'
$entropy=[Text.Encoding]::UTF8.GetBytes('HostZero/pump-reward-wallet/v1')
if($Mode -eq 'status'){
 Get-Content $pubPath
 if(Test-Path $block){Write-Output 'paused'}
 if(Test-Path "$dir/status.json"){Get-Content "$dir/status.json"}
 return
}
if($Mode -eq 'stop'){[IO.File]::WriteAllText($block,'paused');return}
if($Mode -in @('setup','restore')){
 if(Test-Path $keyPath){throw 'A wallet already exists. No changes made.'}
 [void][IO.Directory]::CreateDirectory($dir)
 $acl=Get-Acl -LiteralPath $dir
 $acl.SetAccessRuleProtection($true,$false)
 $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new([Security.Principal.WindowsIdentity]::GetCurrent().User,'FullControl','ContainerInherit,ObjectInherit','None','Allow'))
 Set-Acl -LiteralPath $dir -AclObject $acl
 if($Mode -eq 'setup'){
  $seed=New-Object byte[] 32
  $rng=[Security.Cryptography.RandomNumberGenerator]::Create()
  $rng.GetBytes($seed);$rng.Dispose()
 }else{
  $dialog=New-Object Windows.Forms.OpenFileDialog
  if($dialog.ShowDialog() -ne 'OK'){return}
  $secret=[IO.File]::ReadAllText($dialog.FileName)
  $encoded=$secret | & node.exe -e "let r=JSON.parse(require('fs').readFileSync(0,'utf8'));if(!Array.isArray(r)||r.length!==64)process.exit(1);let k=require('@solana/web3.js').Keypair.fromSecretKey(Uint8Array.from(r));console.log(Buffer.from(k.secretKey.slice(0,32)).toString('base64'))"
  if($LASTEXITCODE){throw 'Invalid Solana keypair file.'}
  $seed=[Convert]::FromBase64String($encoded)
 }
 $enc=[Security.Cryptography.ProtectedData]::Protect($seed,$entropy,'CurrentUser')
 $stream=[IO.File]::Open($keyPath,[IO.FileMode]::CreateNew)
 try{$stream.Write($enc,0,$enc.Length)}finally{$stream.Close()}
}
$seed=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($keyPath),$entropy,'CurrentUser')
if($Mode -eq 'backup'){
 if([Windows.Forms.MessageBox]::Show('Export this wallet as a plaintext Solana keypair? Save only to encrypted offline storage. Anyone with this file controls all funds.','HostZero backup','YesNo','Warning') -ne 'Yes'){return}
 $dialog=New-Object Windows.Forms.SaveFileDialog
 $dialog.Filter='Solana keypair (*.json)|*.json'
 if($dialog.ShowDialog() -ne 'OK'){return}
 $env:HZ_OWNER_EXPORT=$dialog.FileName
 [Convert]::ToBase64String($seed) | & node.exe -e "const fs=require('fs');const k=require('@solana/web3.js').Keypair.fromSeed(Buffer.from(fs.readFileSync(0,'utf8').trim(),'base64'));fs.writeFileSync(process.env.HZ_OWNER_EXPORT,JSON.stringify(Array.from(k.secretKey)),{flag:'wx'})"
 if($LASTEXITCODE){throw 'Backup failed. Select an unused name.'}
 return
}
if($Mode -eq 'start' -and (Test-Path $block)){return}
if($Mode -in @('setup','restore','check')){
 $pub=[Convert]::ToBase64String($seed) | & node.exe -e "const w=require('@solana/web3.js'),k=w.Keypair.fromSeed(Buffer.from(require('fs').readFileSync(0,'utf8').trim(),'base64'));let t=new w.Transaction({recentBlockhash:w.PublicKey.default.toBase58(),feePayer:k.publicKey}).add(new w.TransactionInstruction({programId:w.PublicKey.default,keys:[],data:Buffer.from('offline signature self test')}));t.sign(k);if(!t.verifySignatures())process.exit(1);console.log(k.publicKey.toBase58())"
 if($LASTEXITCODE -or !$pub){throw 'Key verification failed.'}
 if((Test-Path $pubPath) -and (Get-Content $pubPath) -ne $pub){throw 'Wallet mismatch.'}
 [IO.File]::WriteAllText($pubPath,$pub)
 Write-Output $pub
 return
}
$psi=[Diagnostics.ProcessStartInfo]::new()
$psi.FileName=(Get-Command node.exe -CommandType Application|Select-Object -First 1).Source
$psi.WorkingDirectory=$PSScriptRoot
$psi.Arguments='operator.cjs'
$psi.UseShellExecute=$false
$psi.CreateNoWindow=$true
$psi.RedirectStandardInput=$true
$child=[Diagnostics.Process]::Start($psi)
$child.StandardInput.WriteLine([Convert]::ToBase64String($seed))
$child.StandardInput.Close()
[Array]::Clear($seed,0,$seed.Length)
$child.WaitForExit()
if($child.ExitCode){throw 'Operator stopped unexpectedly.'}
