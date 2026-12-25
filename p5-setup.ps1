$ErrorActionPreference = 'Continue'
$script:pass = 0
$script:fail = 0

function Check($name, $cond, $info) {
  if ($cond) { $script:pass++; "PASS: $name" } else { $script:fail++; "FAIL: $name => $info" }
}
function Api($method, $path, $token, $body) {
  $h = @{}
  if ($token) { $h['Authorization'] = "Bearer $token" }
  $p = @{ Uri = "http://localhost:5000/api/v1$path"; Method = $method; UseBasicParsing = $true; TimeoutSec = 30; Headers = $h }
  if ($body) { $p.Body = ($body | ConvertTo-Json -Depth 6); $p.ContentType = 'application/json' }
  try { $r = Invoke-WebRequest @p; return @{ code = $r.StatusCode; json = ($r.Content | ConvertFrom-Json); raw = $r.Content } }
  catch {
    $resp = $_.Exception.Response
    if ($resp) { $sr = New-Object IO.StreamReader($resp.GetResponseStream()); $c = $sr.ReadToEnd(); if (-not $c) { $c = '(empty)' }; try { $j = $c | ConvertFrom-Json } catch { $j = $c }; return @{ code = [int]$resp.StatusCode; json = $j; raw = $c } }
    return @{ code = 0; json = $_.Exception.Message; raw = $_.Exception.Message }
  }
}
function Get-Token($email) {
  $body = @{ email = $email; password = 'Password123' } | ConvertTo-Json
  $r = Invoke-WebRequest -Uri 'http://localhost:3000/api/auth/sign-in/email' -Method POST -Body $body -ContentType 'application/json' -UseBasicParsing -TimeoutSec 15 -SessionVariable sv
  $t = Invoke-WebRequest -Uri 'http://localhost:3000/api/auth/token' -UseBasicParsing -TimeoutSec 15 -WebSession $sv
  return ($t.Content | ConvertFrom-Json).token
}

# 1. Fresh tokens for all three accounts
$seller = Get-Token 'phase3seller@test.com'
$buyer = Get-Token 'phase3buyer@test.com'
$admin = Get-Token 'phase3admin@test.com'
$seller | Set-Content -Path "$env:TEMP\p3_seller.jwt" -NoNewline
$buyer | Set-Content -Path "$env:TEMP\p3_buyer.jwt" -NoNewline
$admin | Set-Content -Path "$env:TEMP\p3_admin.jwt" -NoNewline
Check 'tokens issued' ($seller.Length -gt 100 -and $buyer.Length -gt 100 -and $admin.Length -gt 100) "s=$($seller.Length) b=$($buyer.Length) a=$($admin.Length)"

# 2. Seller applies through the real endpoint (409 is fine — the
#    first setup run already created the application)
$r = Api POST '/seller-applications' $seller @{ businessName = 'Phase5 Stats Store'; businessDescription = 'Store recreated for phase five seller stats'; phone = '01700000000' }
Check 'seller application 201 or 409-duplicate' ($r.code -eq 201 -or $r.code -eq 409) "$($r.code) $($r.raw)"

# 3. Look up my own application, then the admin approves it
$r = Api GET '/seller-applications/me' $seller
$mine = $r.json.data
Check 'my application found' ($null -ne $mine._id) "$($r.code) $($r.raw)"
if ($mine.status -eq 'approved') {
  Check 'application already approved' $true ''
} else {
  $r = Api PATCH "/seller-applications/$($mine._id)" $admin @{ status = 'approved' }
  Check 'application approved 200' ($r.code -eq 200) "$($r.code) $($r.raw)"
}

$r = Api GET '/users/me' $seller
Check 'seller role=seller sellerStatus=approved' ($r.json.data.role -eq 'seller' -and $r.json.data.sellerStatus -eq 'approved') "role=$($r.json.data.role) status=$($r.json.data.sellerStatus)"

# 4. Seller creates a listing, admin approves it
$r = Api POST '/listings' $seller @{ title = 'Phase5 Stats Laptop'; description = 'A laptop listed so the phase five seller stats have real data to count'; price = 3000; condition = 'used'; location = 'Dhaka'; category = 'Electronics & Gadgets'; images = @('https://example.com/p5.jpg') }
Check 'listing created 201' ($r.code -eq 201) "$($r.code) $($r.raw)"
$L5 = $r.json.data._id
$r = Api PATCH "/listings/$L5/status" $admin @{ status = 'approved' }
Check 'listing approved 200' ($r.code -eq 200) "$($r.code) $($r.raw)"

# 5. New buyer orders it
$r = Api POST '/orders' $buyer @{ listingId = $L5; shippingAddress = '12 Phase Five Road, Dhaka' }
Check 'order placed 201' ($r.code -eq 201) "$($r.code) $($r.raw)"
$O7 = $r.json.data._id

# 6. Mark it paid (test-only shortcut, same as the phase 4 probes —
#    the real path is the Stripe webhook)
$uri = (Get-Content .env | Select-String '^MONGODB_URI=').Line -replace '^MONGODB_URI=', ''
$dbName = (Get-Content .env | Select-String '^DB_NAME=').Line -replace '^DB_NAME=', ''
$out = node -e "const {MongoClient,ObjectId}=require('mongodb');(async()=>{const c=new MongoClient('$uri');await c.connect();const db=c.db('$dbName');const r=await db.collection('orders').updateOne({_id:new ObjectId('$O7')},{`$set:{status:'confirmed',paymentStatus:'paid'}});console.log('modified='+r.modifiedCount);await c.close();})()"
Check 'order marked paid' ($out -like '*modified=1*') $out

"L5=$L5 O7=$O7" | Set-Content "$env:TEMP\p5_ids.txt"
"--- RESULT: pass=$($script:pass) fail=$($script:fail) ---"
