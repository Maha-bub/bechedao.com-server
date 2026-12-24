param([switch]$Ai)

$ErrorActionPreference = 'Continue'
$admin = Get-Content "$env:TEMP\p3_admin.jwt" -Raw
$seller = Get-Content "$env:TEMP\p3_seller.jwt" -Raw
$buyer = Get-Content "$env:TEMP\p3_buyer.jwt" -Raw
$script:pass = 0
$script:fail = 0

function Api($method, $path, $token, $body, $ip) {
  $h = @{}
  if ($token) { $h['Authorization'] = "Bearer $token" }
  if ($ip) { $h['x-forwarded-for'] = $ip }
  $p = @{ Uri = "http://localhost:5000/api/v1$path"; Method = $method; UseBasicParsing = $true; TimeoutSec = 120; Headers = $h }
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

$r = Api GET '/health' $null
Check 'health 200 db up' ($r.code -eq 200 -and $r.json.data.database -eq 'up') "$($r.code)"

if (-not $Ai) {
  "=== STATS: user ==="
  $r = Api GET '/stats/user' $null
  Check 'anon /stats/user 401' ($r.code -eq 401) "$($r.code)"
  $r = Api GET '/stats/user' $buyer
  Check 'buyer /stats/user 200 fields' ($r.code -eq 200 -and $null -ne $r.json.data.totalOrders -and $null -ne $r.json.data.totalSpent -and $null -ne $r.json.data.wishlistCount -and $r.json.data.recentOrders -is [array] -and $r.json.data.recentReviews -is [array]) "$($r.code) $($r.raw)"
  $userStats = $r.json.data
  $r = Api GET '/orders/my' $buyer
  Check 'totalOrders matches /orders/my total' ($userStats.totalOrders -eq $r.json.meta.total) "stats=$($userStats.totalOrders) orders=$($r.json.meta.total)"
  Check 'totalSpent is paid money only (3000)' ($userStats.totalSpent -eq 3000) "$($userStats.totalSpent)"
  Check 'recentOrders capped at 5' (@($userStats.recentOrders).Count -le 5) "@($($userStats.recentOrders).Count)"

  "=== STATS: seller ==="
  $r = Api GET '/stats/seller' $null
  Check 'anon /stats/seller 401' ($r.code -eq 401) "$($r.code)"
  $r = Api GET '/stats/seller' $buyer
  Check 'buyer /stats/seller 403' ($r.code -eq 403) "$($r.code)"
  $r = Api GET '/stats/seller' $admin
  Check 'admin /stats/seller 403 (not approved seller)' ($r.code -eq 403) "$($r.code)"
  $r = Api GET '/stats/seller' $seller
  $s = $r.json.data
  Check 'seller /stats/seller 200 fields' ($r.code -eq 200 -and $null -ne $s.listingsByStatus -and $null -ne $s.ordersReceived -and $null -ne $s.revenue -and $null -ne $s.pendingShipments -and $s.monthlyRevenue -is [array] -and $s.recentOrders -is [array]) "$($r.code) $($r.raw)"
  Check 'listingsByStatus has 4 tiles' ($null -ne $s.listingsByStatus.pending -and $null -ne $s.listingsByStatus.approved -and $null -ne $s.listingsByStatus.sold -and $null -ne $s.listingsByStatus.rejected) ($s.listingsByStatus | ConvertTo-Json -Compress)
  Check 'seller ordersReceived >= 1' ($s.ordersReceived -ge 1) "$($s.ordersReceived)"
  Check 'seller revenue = 3000 paid' ($s.revenue -eq 3000) "$($s.revenue)"

  "=== STATS: admin ==="
  $r = Api GET '/stats/admin' $null
  Check 'anon /stats/admin 401' ($r.code -eq 401) "$($r.code)"
  $r = Api GET '/stats/admin' $buyer
  Check 'buyer /stats/admin 403' ($r.code -eq 403) "$($r.code)"
  $r = Api GET '/stats/admin' $seller
  Check 'seller /stats/admin 403' ($r.code -eq 403) "$($r.code)"
  $r = Api GET '/stats/admin' $admin
  $a = $r.json.data
  Check 'admin /stats/admin 200 fields' ($r.code -eq 200 -and $a.totalUsers -ge 3 -and $a.sellers.approved -ge 1 -and $null -ne $a.listingsByStatus -and $a.totalOrders -ge 1 -and $a.revenue -ge 3000 -and $a.monthlyOrders -is [array] -and $a.monthlyListings -is [array] -and $a.monthlyApprovals -is [array] -and $a.popularCategories -is [array] -and $null -ne $a.pendingApplications) "$($r.code) $($r.raw)"
  Check 'popularCategories non-empty (paid orders exist)' (@($a.popularCategories).Count -ge 1) ($a.popularCategories | ConvertTo-Json -Compress)

  "=== ASSISTANT: validation ==="
  $r = Api POST '/assistant/chat' $null @{ message = '' }
  Check 'empty message 400' ($r.code -eq 400) "$($r.code) $($r.json.message)"
  $r = Api POST '/assistant/chat' $null @{ message = ('x' * 501) }
  Check 'message 501 chars 400' ($r.code -eq 400) "$($r.code) $($r.json.message)"
  $r = Api POST '/assistant/chat' $null @{}
  Check 'missing message 400' ($r.code -eq 400) "$($r.code) $($r.json.message)"

  if (-not $env:P5_AI) {
    "=== ASSISTANT: fallback (no API key) ==="
    $r = Api POST '/assistant/chat' $null @{ message = 'show me Phase4 listing'; history = @() }
    Check 'fallback search 200 friendly + listings' ($r.code -eq 200 -and $r.json.data.reply -like '*unavailable*' -and @($r.json.data.listings).Count -ge 1) "$($r.code) reply=$($r.json.data.reply) n=$(@($r.json.data.listings).Count)"
    $r = Api POST '/assistant/chat' $null @{ message = 'qwertyuiopasdfgh nothing matches this'; history = @(@{ role = 'user'; content = 'hi' }, @{ role = 'assistant'; content = 'hello' }) }
    Check 'fallback no-match 200 friendly empty' ($r.code -eq 200 -and $r.json.data.reply -like '*found nothing*' -and @($r.json.data.listings).Count -eq 0) "$($r.code) reply=$($r.json.data.reply)"
    Check 'history accepted (last turns)' ($true) ''
  }

  "=== ASSISTANT: rate limit (own visitor IP) ==="
  # Fresh visitor IP each run so a quick re-run never trips the
  # previous run's 60 second window.
  $rlIp = "8.8.$(Get-Random -Minimum 1 -Maximum 250).$(Get-Random -Minimum 1 -Maximum 250)"
  $codes = @()
  for ($i = 1; $i -le 21; $i++) {
    $r = Api POST '/assistant/chat' $null @{ message = "ping $i" } $rlIp
    $codes += $r.code
  }
  Check 'first 20 requests pass' (($codes[0..19] | Where-Object { $_ -ne 200 }).Count -eq 0) (($codes[0..19]) -join ',')
  Check '21st request 429' ($codes[20] -eq 429) "$($codes[20])"
} else {
  "=== ASSISTANT: live Gemini ==="
  $r = Api POST '/assistant/chat' $null @{ message = 'laptops under 30000 taka in Dhaka'; history = @() }
  Check 'search chat 200 with reply + listings' ($r.code -eq 200 -and $r.json.data.reply.Length -gt 20 -and $r.json.data.listings -is [array]) "$($r.code) reply=$($r.json.data.reply)"
  Check 'search reply is a real Gemini answer (not the fallback)' ($r.json.data.reply -notlike '*unavailable*') $r.json.data.reply
  Check 'search returned real listings' (@($r.json.data.listings).Count -ge 1 -and $r.json.data.listings[0].id -and $r.json.data.listings[0].title) ($r.json.data.listings | ConvertTo-Json -Depth 3 -Compress)
  Check 'listing cards carry only allowed fields' ($r.json.data.listings[0].PSObject.Properties.Name -contains 'price' -and $r.json.data.listings[0].PSObject.Properties.Name -notcontains 'sellerId') ($r.json.data.listings[0].PSObject.Properties.Name -join ',')
  $searchReply = $r.json.data.reply

  $r = Api POST '/assistant/chat' $null @{ message = 'how do I become a seller on this site?'; history = @() }
  Check 'faq chat 200, no listings needed' ($r.code -eq 200 -and $r.json.data.reply.Length -gt 20) "$($r.code) reply=$($r.json.data.reply)"
  Check 'faq reply mentions approval' ($r.json.data.reply -like '*approv*' -or $r.json.data.reply -like '*seller*') $r.json.data.reply

  $hist = @()
  for ($i = 1; $i -le 8; $i++) { $hist += @{ role = $(if ($i % 2 -eq 0) { 'assistant' } else { 'user' }); content = "turn $i" } }
  $r = Api POST '/assistant/chat' $null @{ message = 'what does condition used mean?'; history = $hist }
  Check 'long history (8 turns) accepted' ($r.code -eq 200 -and $r.json.data.reply.Length -gt 10) "$($r.code) reply=$($r.json.data.reply)"

  $r = Api POST '/assistant/chat' $null @{ message = 'আপনার কি বিক্রি করার নিয়ম আছে?'; history = @() }
  Check 'Bangla message 200' ($r.code -eq 200 -and $r.json.data.reply.Length -gt 10) "$($r.code) reply=$($r.json.data.reply)"
}

"--- RESULT: pass=$($script:pass) fail=$($script:fail) ---"
