param(
  [string]$CdpHost = "localhost",
  [int]$Port = 9222,
  [string]$OutDir = ".snapshots",
  [int]$PollMs = 1200,
  [int]$EvalTimeoutMs = 8000
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

function Get-SnapshotExpression {
  return @'
(() => {
  const MAX_FIELDS = 300;
  const MAX_ACTIONS = 140;
  const MAX_TEXT = 180;
  const clip = (v, n = MAX_TEXT) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
  const esc =
    (window.CSS && typeof window.CSS.escape === "function")
      ? window.CSS.escape
      : (s) => String(s).replace(/[^a-zA-Z0-9_-]/g, "\\$&");

  const attr = (el, name) => clip(el?.getAttribute?.(name) || "");

  const isVisible = (el) => {
    if (!el) return false;
    const st = window.getComputedStyle(el);
    if (st.display === "none" || st.visibility === "hidden") return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  const selectorFor = (el) => {
    if (!el || !el.tagName) return "";
    if (el.id) return `#${esc(el.id)}`;
    const parts = [];
    let node = el;
    let depth = 0;
    while (node && node.nodeType === 1 && depth < 5) {
      const tag = node.tagName.toLowerCase();
      if (!tag) break;

      const name = attr(node, "name");
      if (name && /^[a-zA-Z0-9_:-]+$/.test(name)) {
        parts.unshift(`${tag}[name="${name}"]`);
        break;
      }

      let part = tag;
      if (node.classList && node.classList.length) {
        const c = [...node.classList].find((x) => /^[a-zA-Z0-9_-]+$/.test(x));
        if (c) part += `.${c}`;
      }

      if (node.parentElement) {
        const sibs = [...node.parentElement.children].filter((c) => c.tagName.toLowerCase() === tag);
        if (sibs.length > 1) part += `:nth-of-type(${sibs.indexOf(node) + 1})`;
      }
      parts.unshift(part);
      node = node.parentElement;
      depth += 1;
    }
    return parts.join(" > ");
  };

  const labelFor = (el) => {
    if (!el) return "";
    const id = attr(el, "id");
    if (id) {
      const lbl = document.querySelector(`label[for="${esc(id)}"]`);
      if (lbl) return clip(lbl.textContent || "");
    }
    const wrap = el.closest("label");
    if (wrap) return clip(wrap.textContent || "");
    return clip(attr(el, "aria-label") || el.placeholder || "");
  };

  const fields = [...document.querySelectorAll("input, select, textarea")]
    .slice(0, MAX_FIELDS)
    .map((el) => {
      const tag = el.tagName.toLowerCase();
      const type = tag === "input" ? clip(el.type || "text") : tag;
      const options = tag === "select"
        ? [...(el.options || [])].slice(0, 24).map((o) => ({
            value: clip(o.value),
            text: clip(o.textContent || "")
          }))
        : [];
      return {
        tag,
        type,
        selector: selectorFor(el),
        name: attr(el, "name"),
        id: attr(el, "id"),
        placeholder: clip(el.placeholder || ""),
        label: labelFor(el),
        required: !!el.required || attr(el, "aria-required") === "true",
        visible: isVisible(el),
        autocomplete: attr(el, "autocomplete"),
        options
      };
    });

  const actions = [
    ...document.querySelectorAll("button, a, input[type='submit'], input[type='button']")
  ]
    .slice(0, MAX_ACTIONS)
    .map((el) => ({
      tag: el.tagName.toLowerCase(),
      selector: selectorFor(el),
      text: clip(el.innerText || el.textContent || el.value || ""),
      href: el.tagName.toLowerCase() === "a" ? clip(el.href || "") : "",
      visible: isVisible(el)
    }));

  const snapshot = {
    type: "CLAIMLY_ADAPTER_SNAPSHOT",
    captured_at: new Date().toISOString(),
    url: location.href,
    title: clip(document.title),
    host: location.host,
    path: location.pathname,
    summary: {
      forms: document.forms.length,
      fields: fields.length,
      actions: actions.length
    },
    field_candidates: fields,
    action_candidates: actions
  };

  return JSON.stringify(snapshot);
})()
'@
}

function Invoke-CdpEvaluate {
  param(
    [Parameter(Mandatory = $true)][string]$WebSocketUrl,
    [Parameter(Mandatory = $true)][string]$Expression,
    [int]$EvalTimeoutMs = 8000
  )

  $ws = [System.Net.WebSockets.ClientWebSocket]::new()
  $cts = [Threading.CancellationTokenSource]::new($EvalTimeoutMs)
  $token = $cts.Token
  $requestId = 1

  try {
    $ws.ConnectAsync([Uri]$WebSocketUrl, $token).GetAwaiter().GetResult()

    $expressionBase64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($Expression))
    $wrappedExpression = "(() => { const __src = atob('$expressionBase64'); return (0, eval)(__src); })()"

    $message = @{
      id = $requestId
      method = "Runtime.evaluate"
      params = @{
        expression = $wrappedExpression
        returnByValue = $true
        awaitPromise = $true
      }
    } | ConvertTo-Json -Depth 12 -Compress

    $sendBytes = [Text.Encoding]::UTF8.GetBytes($message)
    $sendSeg = [ArraySegment[byte]]::new($sendBytes)
    $ws.SendAsync($sendSeg, [System.Net.WebSockets.WebSocketMessageType]::Text, $true, $token).GetAwaiter().GetResult()

    $buffer = New-Object byte[] 262144
    $sb = [System.Text.StringBuilder]::new()

    while ($true) {
      $seg = [ArraySegment[byte]]::new($buffer)
      $recv = $ws.ReceiveAsync($seg, $token).GetAwaiter().GetResult()
      if ($recv.MessageType -eq [System.Net.WebSockets.WebSocketMessageType]::Close) {
        throw "CDP socket closed."
      }
      $null = $sb.Append([Text.Encoding]::UTF8.GetString($buffer, 0, $recv.Count))

      if (-not $recv.EndOfMessage) {
        continue
      }

      $raw = $sb.ToString()
      $sb.Clear() | Out-Null

      try {
        $obj = $raw | ConvertFrom-Json -Depth 100
      } catch {
        continue
      }

      $idProp = $obj.PSObject.Properties["id"]
      if ($null -eq $idProp) {
        # CDP event (e.g. Runtime.executionContextCreated), not our response.
        continue
      }
      if ([int]$idProp.Value -ne $requestId) {
        continue
      }

      $errorProp = $obj.PSObject.Properties["error"]
      if ($null -ne $errorProp -and $null -ne $errorProp.Value) {
        $messageProp = $errorProp.Value.PSObject.Properties["message"]
        if ($null -ne $messageProp -and $messageProp.Value) {
          throw "CDP error: $($messageProp.Value)"
        }
        throw "CDP error: unknown runtime error."
      }

      $resultProp = $obj.PSObject.Properties["result"]
      if ($null -eq $resultProp -or $null -eq $resultProp.Value) {
        throw "CDP response missing result payload."
      }

      $exceptionProp = $resultProp.Value.PSObject.Properties["exceptionDetails"]
      if ($null -ne $exceptionProp -and $null -ne $exceptionProp.Value) {
        throw "Runtime exception while evaluating snapshot script."
      }

      $innerResultProp = $resultProp.Value.PSObject.Properties["result"]
      if ($null -eq $innerResultProp -or $null -eq $innerResultProp.Value) {
        throw "CDP response missing evaluated result."
      }

      $valueProp = $innerResultProp.Value.PSObject.Properties["value"]
      if ($null -eq $valueProp) {
        throw "CDP response has no serializable value."
      }

      return [string]$valueProp.Value
    }
  } finally {
    try {
      if ($ws.State -eq [System.Net.WebSockets.WebSocketState]::Open) {
        $ws.CloseAsync(
          [System.Net.WebSockets.WebSocketCloseStatus]::NormalClosure,
          "done",
          [Threading.CancellationToken]::None
        ).GetAwaiter().GetResult()
      }
    } catch {}
    $ws.Dispose()
    $cts.Dispose()
  }
}

if (-not (Test-Path $OutDir)) {
  New-Item -Path $OutDir -ItemType Directory | Out-Null
}

$base = "http://$CdpHost`:$Port"
$expression = Get-SnapshotExpression
$seen = [System.Collections.Generic.HashSet[string]]::new()

Write-Host "Watching Chrome tabs on $base for URLs containing #snap ..."
Write-Host "Saving snapshots to: $(Resolve-Path $OutDir)"
Write-Host "Press Ctrl+C to stop."

while ($true) {
  try {
    $tabs = Invoke-RestMethod -Uri "$base/json" -Method Get
  } catch {
    Start-Sleep -Milliseconds $PollMs
    continue
  }

  foreach ($tab in $tabs) {
    try {
      if ($tab.type -ne "page") { continue }
      $url = [string]$tab.url
      if (-not $url.ToLowerInvariant().Contains("#snap")) { continue }
      if (-not $tab.webSocketDebuggerUrl) { continue }

      # Capture once per unique tab URL with #snap to avoid duplicate writes while polling.
      $captureKey = "$($tab.id)|$url"
      if ($seen.Contains($captureKey)) { continue }

      $json = Invoke-CdpEvaluate `
        -WebSocketUrl ([string]$tab.webSocketDebuggerUrl) `
        -Expression $expression `
        -EvalTimeoutMs $EvalTimeoutMs
      if ([string]::IsNullOrWhiteSpace($json)) { continue }

      $obj = $json | ConvertFrom-Json -Depth 100
      $hostSafe = ([string]$obj.host -replace "[^a-zA-Z0-9.-]", "_")
      if ([string]::IsNullOrWhiteSpace($hostSafe)) { $hostSafe = "unknown-host" }
      $stamp = (Get-Date).ToString("yyyyMMdd-HHmmss")
      $file = Join-Path $OutDir "snap-$hostSafe-$stamp.json"
      $json | Out-File -FilePath $file -Encoding utf8

      $null = $seen.Add($captureKey)
      Write-Host "Saved: $file"
    } catch {
      Write-Warning "Snapshot failed for a tab: $($_.Exception.Message)"
    }
  }

  Start-Sleep -Milliseconds $PollMs
}
