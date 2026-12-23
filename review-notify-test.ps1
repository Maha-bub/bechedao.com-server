$ErrorActionPreference = 'Continue'
$admin = Get-Content "$env:TEMP\p3_admin.jwt" -Raw
$seller = Get-Content "$env:TEMP\p3_seller.jwt" -Raw
$buyer = Get-Content "$env:TEMP\p3_buyer.jwt" -Raw
$O2 = '6b2bdb42fc9be84ef5977225'
$O3 = '6b2bdb45fc9be84ef5977227'
$L2 = '6b2bdacefc9be84ef597721b'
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

"=== SETUP: a fresh delivered order O5 (O2 was refunded above) ==="
$me = Api GET '/users/me' $seller
$sellerId = $me.json.data._id
Check 'seller /users/me for id' ($me.code -eq 200 -and $null -ne $sellerId) "$($me.code)"
$r = Api POST '/orders' $buyer @{ listingId = $L2; shippingAddress = '88 Lake View, Banani, Dhaka' }
$O5 = $r.json.data._id
Check 'O5 placed' ($r.code -eq 201) "$($r.code) $($r.json.raw)"
$uri = (Get-Content .env | Select-String '^MONGODB_URI=').Line -replace '^MONGODB_URI=', ''
$dbName = (Get-Content .env | Select-String '^DB_NAME=').Line -replace '^DB_NAME=', ''
node -e "const {MongoClient,ObjectId}=require('mongodb');(async()=>{const c=new MongoClient('$uri');await c.connect();const db=c.db('$dbName');const r=await db.collection('orders').updateOne({_id:new ObjectId('$O5')},{`$set:{status:'confirmed',paymentStatus:'paid'}});console.log('CONFIRMED',r.modifiedCount);await c.close();})()"
$r = Api PATCH "/orders/$O5/shipped" $seller @{}
Check 'O5 shipped' ($r.code -eq 200) "$($r.code)"
$r = Api PATCH "/orders/$O5/delivered" $buyer @{}
Check 'O5 delivered' ($r.code -eq 200) "$($r.code)"

"=== REVIEW ==="
$r = Api POST '/reviews' $null @{ orderId = $O5; rating = 5 }
Check 'anon review 401' ($r.code -eq 401) "$($r.code)"

$r = Api POST '/reviews' $seller @{ orderId = $O5; rating = 5 }
Check 'non-buyer review 403' ($r.code -eq 403) "$($r.code) $($r.json.message)"

$r = Api POST '/reviews' $buyer @{ orderId = $O3; rating = 5 }
Check 'not-delivered review 409' ($r.code -eq 409) "$($r.code) $($r.json.message)"

$r = Api POST '/reviews' $buyer @{ orderId = $O5; rating = 6 }
Check 'rating 6 -> 400' ($r.code -eq 400) "$($r.code) $($r.json.message)"

$r = Api POST '/reviews' $buyer @{ orderId = $O5; rating = 0 }
Check 'rating 0 -> 400' ($r.code -eq 400) "$($r.code)"

$r = Api POST '/reviews' $buyer @{ orderId = $O5; rating = 4; comment = 'Great seller, fast shipping' }
$R1 = $r.json.data._id
Check 'buyer reviews delivered order 201' ($r.code -eq 201 -and $r.json.data.rating -eq 4) "$($r.code) $($r.json.message)"

$r = Api POST '/reviews' $buyer @{ orderId = $O5; rating = 5 }
Check 'second review same order 409' ($r.code -eq 409) "$($r.code) $($r.json.message)"

$r = Api GET '/reviews/featured' $null
Check 'GET /reviews/featured 200 has R1' ($r.code -eq 200 -and (@($r.json.data | ForEach-Object _id) -contains $R1)) "$($r.code) count=$(@($r.json.data).Count)"

$r = Api GET "/reviews/seller/$sellerId" $null
Check 'GET /reviews/seller/:id 200 has R1' ($r.code -eq 200 -and (@($r.json.data | ForEach-Object _id) -contains $R1)) "$($r.code)"

$r = Api GET '/reviews/my' $buyer
Check 'GET /reviews/my has R1' ($r.code -eq 200 -and (@($r.json.data | ForEach-Object _id) -contains $R1)) "$($r.code)"

$r = Api GET '/reviews/my' $null
Check 'anon /reviews/my 401' ($r.code -eq 401) "$($r.code)"

$r = Api GET '/reviews' $admin
Check 'GET /reviews admin 200 total>=1' ($r.code -eq 200 -and $r.json.meta.total -ge 1) "$($r.code) meta=$($r.json.meta)"

$r = Api GET '/reviews' $seller
Check 'GET /reviews seller 403' ($r.code -eq 403) "$($r.code)"

$r = Api DELETE "/reviews/$R1" $seller
Check 'DELETE review seller 403' ($r.code -eq 403) "$($r.code)"

$r = Api DELETE "/reviews/$R1" $admin
Check 'DELETE review admin 200' ($r.code -eq 200) "$($r.code) $($r.json.message)"

$r = Api GET "/reviews/seller/$sellerId" $null
Check 'R1 gone after delete' ($r.code -eq 200 -and (@($r.json.data | ForEach-Object _id) -notcontains $R1)) "$($r.code)"

$r = Api DELETE "/reviews/$R1" $admin
Check 'delete twice 404' ($r.code -eq 404) "$($r.code)"

"=== NOTIFICATION ==="
$r = Api GET '/notifications' $seller
Check 'seller notifications 200 has New order' ($r.code -eq 200 -and (@($r.json.data | Where-Object { $_.type -eq 'order' }).Count -ge 1)) "$($r.code) meta=$($r.json.meta)"
$sellerNotif = @($r.json.data | Where-Object { $_.type -eq 'order' -and -not $_.read } | Select-Object -First 1)

$r = Api GET '/notifications' $buyer
Check 'buyer notifications 200' ($r.code -eq 200 -and $null -ne $r.json.meta) "$($r.code) total=$($r.json.meta.total)"

$r = Api GET '/notifications' $null
Check 'anon notifications 401' ($r.code -eq 401) "$($r.code)"

if ($sellerNotif) {
  $r = Api PATCH "/notifications/$($sellerNotif._id)/read" $seller @{}
  Check 'mark own notification read 200 read=true' ($r.code -eq 200 -and $r.json.data.read -eq $true) "$($r.code) $($r.json.message)"
  $r = Api PATCH "/notifications/$($sellerNotif._id)/read" $buyer @{}
  Check "other user's notification 404" ($r.code -eq 404) "$($r.code) $($r.json.message)"
} else {
  Check 'seller has an unread order notification' $false 'none found'
}

$r = Api PATCH '/notifications/bogus/read' $seller @{}
Check 'invalid notification id 400' ($r.code -eq 400) "$($r.code) $($r.json.message)"

"--- RESULT: pass=$($script:pass) fail=$($script:fail) ---"
