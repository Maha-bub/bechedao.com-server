# Temporary Phase A end-to-end probe (untracked). Exercises the three
# flows the user asked about plus every dashboard data endpoint.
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
function Get-CookieSession($email, $password) {
  $body = @{ email = $email; password = $password } | ConvertTo-Json
  Invoke-WebRequest -Uri 'http://localhost:3000/api/auth/sign-in/email' -Method POST -Body $body -ContentType 'application/json' -UseBasicParsing -TimeoutSec 15 -SessionVariable sv | Out-Null
  return $sv
}

"=== Setup: tokens ==="
$seller = Get-Token 'phase3seller@test.com'
$buyer = Get-Token 'phase3buyer@test.com'
$admin = Get-Token 'phase3admin@test.com'
Check 'tokens issued' ($seller.Length -gt 100 -and $buyer.Length -gt 100 -and $admin.Length -gt 100) "s=$($seller.Length) b=$($buyer.Length) a=$($admin.Length)"

"=== A1: seller listing form -> API -> DB ==="
$cat = (Api GET '/categories' $null $null).json.data
$catName = if ($cat -and $cat.Count -gt 0) { $cat[0].name } else { 'General' }
$noToken = Api POST '/listings' $null @{ title = 'No auth probe'; description = 'x'; price = 1; condition = 'used'; location = 'Dhaka'; category = $catName; images = @() }
Check 'POST /listings without token -> 401' ($noToken.code -eq 401) "$($noToken.code) $($noToken.raw)"
$byBuyer = Api POST '/listings' $buyer @{ title = 'Buyer cannot list'; description = 'x'; price = 1; condition = 'used'; location = 'Dhaka'; category = $catName; images = @() }
Check 'POST /listings as user -> 403' ($byBuyer.code -eq 403) "$($byBuyer.code) $($byBuyer.raw)"
$created = Api POST '/listings' $seller @{ title = 'Phase A Test Camera'; description = 'A vintage film camera tested through the phase A probe.'; price = 4500; condition = 'used'; location = 'Dhaka'; category = $catName; images = @('https://picsum.photos/seed/phasea/600/600') }
Check 'POST /listings as approved premium seller -> 201 pending' ($created.code -eq 201 -and $created.json.data.status -eq 'pending') "$($created.code) $($created.raw)"
$newId = $created.json.data._id
Check 'new listing id returned' ([bool]$newId) "$($created.raw)"
$mine = Api GET '/listings/mine?limit=50' $seller $null
$inMine = $false
if ($mine.json.data) { foreach ($l in $mine.json.data) { if ($l._id -eq $newId) { $inMine = $true } } }
Check 'GET /listings/mine contains the new listing' ($inMine -and $mine.code -eq 200) "$($mine.code) count=$($mine.json.data.Count)"

"=== A2: admin approve + feature -> home featured ==="
$appr = Api PATCH "/listings/$newId/status" $admin @{ status = 'approved' }
Check 'admin approves listing -> 200 approved' ($appr.code -eq 200 -and $appr.json.data.status -eq 'approved') "$($appr.code) $($appr.raw)"
$feat = Api PATCH "/listings/$newId/feature" $admin @{ featured = $true }
Check 'admin features listing -> 200 featured' ($feat.code -eq 200 -and $feat.json.data.featured -eq $true) "$($feat.code) $($feat.raw)"
$featured = Api GET '/listings/featured' $null $null
$inFeatured = $false
if ($featured.json.data) { foreach ($l in $featured.json.data) { if ($l._id -eq $newId) { $inFeatured = $true } } }
Check 'public GET /listings/featured includes it' ($featured.code -eq 200 -and $inFeatured) "$($featured.code) count=$($featured.json.data.Count)"
$publicList = Api GET '/listings?limit=9' $null $null
$inPublic = $false
if ($publicList.json.data) { foreach ($l in $publicList.json.data) { if ($l._id -eq $newId) { $inPublic = $true } } }
Check 'public browse includes approved listing' ($publicList.code -eq 200 -and $inPublic) "$($publicList.code)"

"=== A3: admin seller applications ==="
$pendingApps = Api GET '/seller-applications?status=pending&limit=10' $admin $null
Check 'admin pending applications list -> 200' ($pendingApps.code -eq 200) "$($pendingApps.code) $($pendingApps.raw)"
Check 'pending applications have applicant data' (($pendingApps.json.data.Count -gt 0) -and ($pendingApps.json.data[0].PSObject.Properties.Name -contains 'applicant')) "keys=$($pendingApps.json.data[0].PSObject.Properties.Name -join ',')"
$byBuyerApps = Api GET '/seller-applications' $buyer $null
Check 'applications list as user -> 403' ($byBuyerApps.code -eq 403) "$($byBuyerApps.code)"
# Fresh applicant for approve flow
$signBody = @{ email = 'phasea-seller@test.com'; password = 'Password123'; name = 'Phase A Seller'; role = 'seller' } | ConvertTo-Json
try { Invoke-WebRequest -Uri 'http://localhost:3000/api/auth/sign-up/email' -Method POST -Body $signBody -ContentType 'application/json' -UseBasicParsing -TimeoutSec 15 | Out-Null } catch { }
Start-Sleep -Seconds 1
$newApp = Api GET '/seller-applications?status=pending&limit=20' $admin $null
$appId = $null
if ($newApp.json.data) { foreach ($a in $newApp.json.data) { if ($a.applicant -and $a.applicant.email -eq 'phasea-seller@test.com') { $appId = $a._id } } }
Check 'fresh seller signup created an application' ([bool]$appId) "pending=$($newApp.json.data.Count)"
if ($appId) {
  $approve = Api PATCH "/seller-applications/$appId" $admin @{ status = 'approved' }
  Check 'admin approves application -> 200' ($approve.code -eq 200 -and $approve.json.data.status -eq 'approved') "$($approve.code) $($approve.raw)"
}
# Reject flow with a second fresh applicant
$signBody2 = @{ email = 'phasea-seller2@test.com'; password = 'Password123'; name = 'Phase A Seller Two'; role = 'seller' } | ConvertTo-Json
try { Invoke-WebRequest -Uri 'http://localhost:3000/api/auth/sign-up/email' -Method POST -Body $signBody2 -ContentType 'application/json' -UseBasicParsing -TimeoutSec 15 | Out-Null } catch { }
Start-Sleep -Seconds 1
$apps2 = Api GET '/seller-applications?status=pending&limit=20' $admin $null
$app2Id = $null
if ($apps2.json.data) { foreach ($a in $apps2.json.data) { if ($a.applicant -and $a.applicant.email -eq 'phasea-seller2@test.com') { $app2Id = $a._id } } }
if ($app2Id) {
  $reject = Api PATCH "/seller-applications/$app2Id" $admin @{ status = 'rejected'; reason = 'Phase A probe: incomplete business details' }
  Check 'admin rejects application with reason -> 200' ($reject.code -eq 200 -and $reject.json.data.status -eq 'rejected' -and $reject.json.data.rejectionReason) "$($reject.code) $($reject.raw)"
} else { Check 'reject flow applicant found' $false 'no pending app for phasea-seller2' }

"=== A4: dashboard data endpoints (role smoke) ==="
$u1 = Api GET '/stats/user' $buyer $null;        Check 'user stats' ($u1.code -eq 200) "$($u1.code) $($u1.raw)"
$u2 = Api GET '/orders/my' $buyer $null;         Check 'user orders' ($u2.code -eq 200) "$($u2.code)"
$u3 = Api GET '/users/me/wishlist' $buyer $null; Check 'user wishlist' ($u3.code -eq 200) "$($u3.code)"
$u4 = Api GET '/reviews/my' $buyer $null;        Check 'user reviews' ($u4.code -eq 200) "$($u4.code)"
$u5 = Api GET '/seller-applications/me' $buyer $null; Check 'user application me' ($u5.code -eq 200) "$($u5.code) $($u5.raw)"
$u6 = Api GET '/users/me' $buyer $null;          Check 'user profile' ($u6.code -eq 200) "$($u6.code)"
$s1 = Api GET '/stats/seller' $seller $null;     Check 'seller stats' ($s1.code -eq 200) "$($s1.code) $($s1.raw)"
$s2 = Api GET '/orders/sales' $seller $null;     Check 'seller sales' ($s2.code -eq 200) "$($s2.code)"
$a1 = Api GET '/stats/admin' $admin $null;       Check 'admin stats' ($a1.code -eq 200) "$($a1.code) $($a1.raw)"
$a2 = Api GET '/users?limit=10' $admin $null;    Check 'admin users' ($a2.code -eq 200) "$($a2.code)"
$a3 = Api GET '/listings/admin?limit=10' $admin $null; Check 'admin listings' ($a3.code -eq 200) "$($a3.code)"
$a4 = Api GET '/orders?limit=10' $admin $null;   Check 'admin orders' ($a4.code -eq 200) "$($a4.code)"
$a5 = Api GET '/payments?limit=10' $admin $null; Check 'admin transactions' ($a5.code -eq 200) "$($a5.code)"
$a6 = Api GET '/reviews?limit=10' $admin $null;  Check 'admin reviews' ($a6.code -eq 200) "$($a6.code)"
$a7 = Api GET '/categories?limit=10' $admin $null; Check 'admin categories' ($a7.code -eq 200) "$($a7.code)"

"=== Client SSR checks ==="
$homeHtml = try { (Invoke-WebRequest -Uri 'http://localhost:3000/' -UseBasicParsing -TimeoutSec 30).Content } catch { '' }
Check 'home page renders' ($homeHtml.Length -gt 1000) "len=$($homeHtml.Length)"
Check 'home shows the featured listing title' ($homeHtml -like '*Phase A Test Camera*') 'title missing from SSR html'
$buyerSv = Get-CookieSession 'phase3buyer@test.com' 'Password123'
$dash = try { (Invoke-WebRequest -Uri 'http://localhost:3000/dashboard/user' -UseBasicParsing -TimeoutSec 30 -WebSession $buyerSv).Content } catch { '' }
Check 'user dashboard renders when signed in' ($dash -like '*Welcome back*') "len=$($dash.Length)"
$sellerSv = Get-CookieSession 'phase3seller@test.com' 'Password123'
$sdash = try { (Invoke-WebRequest -Uri 'http://localhost:3000/dashboard/seller' -UseBasicParsing -TimeoutSec 30 -WebSession $sellerSv).Content } catch { '' }
Check 'seller dashboard renders when signed in' ($sdash -like '*Welcome back*') "len=$($sdash.Length)"
$adminSv = Get-CookieSession 'phase3admin@test.com' 'Password123'
$adash = try { (Invoke-WebRequest -Uri 'http://localhost:3000/dashboard/admin' -UseBasicParsing -TimeoutSec 30 -WebSession $adminSv).Content } catch { '' }
Check 'admin dashboard renders when signed in' (($adash -like '*overview*') -or ($adash -like '*Welcome*')) "len=$($adash.Length)"

""
"RESULT: $script:pass passed, $script:fail failed"
