$ErrorActionPreference = 'Continue'
$admin = Get-Content "$env:TEMP\p3_admin.jwt" -Raw
$seller = Get-Content "$env:TEMP\p3_seller.jwt" -Raw
$buyer = Get-Content "$env:TEMP\p3_buyer.jwt" -Raw
$L1 = '6b2bdacdfc9be84ef597721a'
$L3 = '6b2bdacefc9be84ef597721c'
$O5 = '6b2bddbd1cdc0c87dbb6984e'
$O3 = '6b2bdb45fc9be84ef5977227'
$script:pass = 0
$script:fail = 0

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
function Check($name, $cond, $info) {
  if ($cond) { $script:pass++; "PASS: $name" } else { $script:fail++; "FAIL: $name => $info" }
}

"=== GUARDS on delivered O5 ==="
$r = Api PATCH "/orders/$O5/delivered" $seller @{}
Check 'deliver twice 409' ($r.code -eq 409) "$($r.code) $($r.json.message)"

$r = Api PATCH "/orders/$O5/shipped" $admin @{}
Check 'ship by admin non-party 403' ($r.code -eq 403) "$($r.code) $($r.json.message)"

$r = Api PATCH "/orders/$O5/refund" $seller @{}
Check 'refund by seller 403' ($r.code -eq 403) "$($r.code) $($r.json.message)"

$r = Api PATCH "/orders/$O5/refund" $admin @{}
Check 'refund delivered order without payment 409' ($r.code -eq 409) "$($r.code) $($r.json.message)"

$r = Api PATCH "/orders/$O3/refund" $admin @{}
Check 'refund unpaid order 409' ($r.code -eq 409) "$($r.code) $($r.json.message)"

"=== GUARDS on a fresh confirmed-not-shipped order O6 ==="
$r = Api POST '/orders' $buyer @{ listingId = $L1; shippingAddress = '31 Hill Road, Cantonment, Dhaka' }
$O6 = $r.json.data._id
Check 'O6 placed' ($r.code -eq 201) "$($r.code) $($r.json.raw)"
$uri = (Get-Content .env | Select-String '^MONGODB_URI=').Line -replace '^MONGODB_URI=', ''
$dbName = (Get-Content .env | Select-String '^DB_NAME=').Line -replace '^DB_NAME=', ''
node -e "const {MongoClient,ObjectId}=require('mongodb');(async()=>{const c=new MongoClient('$uri');await c.connect();const db=c.db('$dbName');const r=await db.collection('orders').updateOne({_id:new ObjectId('$O6')},{`$set:{status:'confirmed',paymentStatus:'paid'}});console.log('CONFIRMED',r.modifiedCount);await c.close();})()"

$r = Api PATCH "/orders/$O6/delivered" $buyer @{}
Check 'deliver before ship 409' ($r.code -eq 409) "$($r.code) $($r.json.message)"

$r = Api PATCH "/orders/$O6/shipped" $buyer @{}
Check 'ship by buyer 403' ($r.code -eq 403) "$($r.code) $($r.json.message)"

$r = Api PATCH "/orders/$O6/delivered" $seller @{}
Check 'deliver confirmed-not-shipped by seller 409' ($r.code -eq 409) "$($r.code) $($r.json.message)"

$r = Api PATCH "/orders/$O6/shipped" $seller @{}
Check 'seller ships confirmed 200' ($r.code -eq 200 -and $r.json.data.status -eq 'shipped') "$($r.code) $($r.json.data.status)"

$r = Api PATCH "/orders/$O6/delivered" $buyer @{}
Check 'buyer delivers shipped 200' ($r.code -eq 200 -and $r.json.data.status -eq 'delivered') "$($r.code) $($r.json.data.status)"

$r = Api PATCH "/orders/$O6/cancel" $buyer @{}
Check 'cancel delivered 409' ($r.code -eq 409) "$($r.code) $($r.json.message)"

"=== SOLD listing is not purchasable ==="
node -e "const {MongoClient,ObjectId}=require('mongodb');(async()=>{const c=new MongoClient('$uri');await c.connect();const db=c.db('$dbName');const r=await db.collection('listings').updateOne({_id:new ObjectId('$L3')},{`$set:{status:'sold'}});console.log('SOLD',r.modifiedCount);await c.close();})()"

$r = Api POST '/orders' $buyer @{ listingId = $L3; shippingAddress = '5 River Road, Dhaka' }
Check 'order on sold listing 404' ($r.code -eq 404) "$($r.code) $($r.json.message)"

$r = Api POST '/payments/checkout' $buyer @{ listingId = $L3; shippingAddress = '5 River Road, Dhaka' }
Check 'checkout on sold listing 404' ($r.code -eq 404) "$($r.code) $($r.json.message)"

"--- RESULT: pass=$($script:pass) fail=$($script:fail) ---"
