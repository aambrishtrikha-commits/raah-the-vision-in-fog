<?php
declare(strict_types=1);
header('Cache-Control: private, no-store, max-age=0');
header('X-Robots-Tag: noindex, nofollow, noarchive');
header('Referrer-Policy: same-origin');
header("Content-Security-Policy: default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self' https://api.github.com; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
header('X-Content-Type-Options: nosniff');
function stop(int $code): void { http_response_code($code); exit; }
if (($_SERVER['HTTP_HOST'] ?? '') !== 'raah.appd.ai') stop(403);
$dir = dirname(__DIR__,2).'/.raah-analytics';
$search = $dir.'/search-daily.json';
$config=json_decode((string)@file_get_contents($dir.'/insights-access.json'),true);
if (!is_string($config['login']??null) || !is_string($config['sync']??null)) stop(503);
$ga = $dir.'/ga4-daily.json';
$verification=$dir.'/ga4-check.json';
$post = $_SERVER['REQUEST_METHOD'] === 'POST';
if ($post && isset($_GET['sync'])) {
    if(!in_array($_GET['sync'],['','ga4','ga4-check'],true)) stop(400);
    $isGa = $_GET['sync']!=='';
    if($_GET['sync']==='ga4-check') $ga=$verification;
    if ($isGa) $search=$ga;
    if (!hash_equals($config['sync'],hash('sha256',$_SERVER['HTTP_X_RAAH_SYNC'] ?? ''))) stop(403);
    $rows = json_decode((string)file_get_contents('php://input',false,null,0,131072),true);
    if (!is_array($rows) || !$rows || count($rows)>500) stop(400);
    foreach ($rows as $day=>$v) {
        if (!preg_match('/^\d{4}-\d\d-\d\d$/D',(string)$day) || strtotime($day)===false ||
            gmdate('Y-m-d',strtotime($day))!==$day || $day>gmdate('Y-m-d',time()+($isGa?19800:0)) ||
            !is_array($v) || count($v)!==4 || !is_int($v[0]??null) || !is_int($v[1]??null) ||
            $v[0]<0 || $v[1]<0 || !is_numeric($v[2]??null) || !is_finite((float)$v[2]) ||
            $v[2]<0 || ($isGa ? (!is_int($v[2]) || !is_int($v[3]??null) || $v[3]<0) : !is_bool($v[3]??null))) stop(400);
    }
    if (!is_dir($dir) && !@mkdir($dir,0700)) stop(503);
    $old = is_file($search) ? json_decode((string)file_get_contents($search),true) : ['days'=>[]];
    if (!is_array($old['days']??null)) stop(503);
    $tmp = tempnam($dir,'gsc');
    $json = json_encode(['updated'=>gmdate('c'),'days'=>$rows+$old['days']]);
    if (!$tmp || !$json || file_put_contents($tmp,$json)!==strlen($json) || !rename($tmp,$search)) stop(503);
    stop(204);
}
ini_set('session.use_strict_mode','1');
ini_set('session.use_only_cookies','1');
session_name('__Host-RaahInsights');
session_set_cookie_params(['path'=>'/','secure'=>true,'httponly'=>true,'samesite'=>'Strict']);
session_start();
$error = '';
if ($post) {
    if (($_SERVER['HTTP_ORIGIN']??'') !== 'https://raah.appd.ai') stop(403);
    if (isset($_POST['logout'])) {
        $_SESSION=[]; session_destroy();
        header('Location: /insights.php',true,303); exit;
    }
    if (is_string($_POST['key']??null) && hash_equals($config['login'],hash('sha256',$_POST['key']))) {
        session_regenerate_id(true);
        $_SESSION['until']=time()+14400;
        header('Location: /insights.php',true,303); exit;
    }
    http_response_code(403);
    $error='Access key did not match. Try again.';
}
$ok=($_SESSION['until']??0)>time();
session_write_close();
if (isset($_GET['data'])) {
    if (!$ok) stop(401);
    header('Content-Type: application/json');
    function readReport(string $path) {
        if (!is_file($path)) return null;
        $rows=json_decode((string)@file_get_contents($path),true);
        if (!is_array($rows)) stop(503);
        return $rows;
    }
    if (!is_readable($dir)) stop(503);
    echo json_encode(['today'=>gmdate('Y-m-d'),'events'=>readReport($dir.'/filtered-v2.json'),'search'=>readReport($search),'ga'=>readReport($ga),'check'=>readReport($verification)]);
    exit;
}
?>
<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Raah • Insights</title><link rel="icon" href="/icon.svg"><link rel="stylesheet" href="/insights.css">
<body><header><picture><source media="(prefers-reduced-motion: reduce)" srcset="still.svg"><img width="100" height="32" src="Raah.svg" alt="Raah"></picture><b>Insights</b>
<?php if ($ok): ?><form method="post"><button name="logout">Sign out</button></form><?php endif ?></header>
<?php if (!$ok): ?>
<main class="login"><small>APPD AI / PRIVATE</small><h1>Traffic insights</h1><p>Sign in to review Raah’s daily visits, GitHub activity and Google Search performance.</p>
<form method="post"><label>Access key<input name="key" type="password" autocomplete="current-password" required></label><p role="alert"><?=$error?></p><button class="primary">Open dashboard →</button></form></main>
<?php else: ?>
<main><div class="line"><h1>Traffic overview</h1><button id="refresh">Refresh</button><button id="csv" disabled>Export CSV</button></div>
<div class="line filters"><label>Period<select id="range"><option value="7">Last 7 days</option><option selected value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="0">Custom</option></select></label>
<label>From<input type="date" id="start"></label><label>Through<input type="date" id="end"></label>
<label>Channel<select id="channel"><option value="">All campaigns</option></select></label></div>
<p id="status" role="status">Loading private counters…</p>
<div id="report" hidden>
<section id="metrics"></section>
<h2>Campaign performance</h2><div id="channels"></div><p id="note"></p>
<h2>Day by day <small>UTC</small></h2><div id="daily" class="scroll"></div>
<p>Visits require an interaction on a visible page. Known bots and previews are excluded. Conversion = GitHub clicks ÷ engaged visits. Repeat clicks can exceed 100%. A dash means no denominator or no coverage. Counts are events, not unique people.</p>
<h2>Google Analytics 4 <small>ALL TRAFFIC · IST</small></h2><a href="https://analytics.google.com/analytics/web/#/a384596452p571838735/realtime/overview" target="_blank" rel="noopener noreferrer">Open Google Realtime ↗</a><p id="check"></p><p id="gaStatus"></p><div id="ga" class="scroll"></div>
<h2>Google Search <small>RAAH.APPD.AI · ALL CHANNELS</small></h2><p id="fresh"></p><section id="google"></section><div id="search" class="scroll"></div>
<h2>GitHub <small>REPOSITORY TOTALS · NOW</small></h2><p id="repo">Checking repository…</p>
</div></main><script src="insights.js?v=2"></script>
<?php endif ?>
<footer><picture><source media="(prefers-reduced-motion: reduce)" srcset="static.webp"><img width="72" src="festive.webp" alt="AppD AI"></picture>Private reporting · Raah Vision Studio</footer></body></html>
