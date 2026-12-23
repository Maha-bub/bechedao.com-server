$ErrorActionPreference = 'Continue'
$sessionId = (Get-Content "$env:TEMP\p4_session.txt" -Raw).Trim() -replace '^SESSION=', ''
$script:pass = 0
$script:fail = 0

function Check($name, $cond, $info) {
  if ($cond) { $script:pass++; "PASS: $name" } else { $script:fail++; "FAIL: $name => $info" }
}

function Post-Webhook($sigHeader, $body) {
  $tmp = New-TemporaryFile
  Set-Content -Path $tmp -Value $body -NoNewline -Encoding ASCII
  $args = @('-s', '-o', '-', '-w', '|%{http_code}', '-X', 'POST',
    'http://localhost:5000/api/v1/payments/webhook',
    '-H', 'Content-Type: application/json')
  if ($sigHeader) { $args += @('-H', "stripe-signature: $sigHeader") }
  $args += @('-d', "@$tmp")
  $out = & curl.exe @args
  Remove-Item $tmp
  $text = ($out -join '')
  $idx = $text.LastIndexOf('|')
  return @{ code = [int]$text.Substring($idx + 1); body = $text.Substring(0, $idx) }
}

# Event body for our real (still unpaid) checkout session.
$body = '{"id":"evt_test","object":"event","type":"checkout.session.completed","data":{"object":{"id":"' + $sessionId + '","object":"checkout.session","payment_status":"unpaid"}}}'

# 1. Missing signature header.
$r = Post-Webhook $null $body
Check 'webhook no signature 400' ($r.code -eq 400 -and $r.body -like '*stripe-signature*') "$($r.code) $($r.body)"

# 2. Bogus signature.
$r = Post-Webhook 't=1700000000,v1=deadbeef' $body
Check 'webhook bad signature 400' ($r.code -eq 400 -and $r.body -like '*Invalid*') "$($r.code) $($r.body)"

# 3. Valid signature, signed with the STRIPE_WEBHOOK_SECRET from .env
#    exactly the way Stripe signs real deliveries.
$secret = (Get-Content .env | Select-String '^STRIPE_WEBHOOK_SECRET=').Line -replace '^STRIPE_WEBHOOK_SECRET=', ''
$ts = [DateTimeOffset]::Now.ToUnixTimeSeconds()
$msg = "$ts.$body"
$key = [Text.Encoding]::UTF8.GetBytes($secret)
$hmac = [System.Security.Cryptography.HMACSHA256]::new($key)
$hex = ([BitConverter]::ToString($hmac.ComputeHash([Text.Encoding]::UTF8.GetBytes($msg))) -replace '-', '').ToLower()
$r = Post-Webhook "t=$ts,v1=$hex" $body
Check 'webhook valid signature 200 received' ($r.code -eq 200 -and $r.body -like '*received*') "$($r.code) $($r.body)"

# 4. The session is unpaid, so the payment must stay pending.
$buyer = Get-Content "$env:TEMP\p3_buyer.jwt" -Raw
$resp = Invoke-WebRequest -Uri 'http://localhost:5000/api/v1/payments/my' -Headers @{ Authorization = "Bearer $buyer" } -UseBasicParsing
$pay = ($resp.Content | ConvertFrom-Json).data | Where-Object { $_.checkoutSessionId -eq $sessionId }
Check 'payment still pending after webhook (unpaid session)' ($pay.status -eq 'pending') "$($pay.status)"

"--- RESULT: pass=$($script:pass) fail=$($script:fail) ---"
