<?php
declare(strict_types=1);

header('Cache-Control: no-store');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    http_response_code(405);
    exit;
}

if (($_SERVER['HTTP_HOST'] ?? '') !== 'raah.appd.ai'
    || ($_SERVER['HTTP_ORIGIN'] ?? '') !== 'https://raah.appd.ai') {
    http_response_code(403);
    exit;
}

$request = json_decode((string) file_get_contents('php://input', false, null, 0, 128), true);
$event = $request['event'] ?? '';
$events = [
    'short_visit', 'short_github_click',
    'linkedin_visit', 'linkedin_github_click',
    'facebook_visit', 'facebook_github_click',
    'instagram_visit', 'instagram_github_click',
    'whatsapp_visit', 'whatsapp_github_click',
    'other_github_click',
];
if (!in_array($event, $events, true)) {
    http_response_code(400);
    exit;
}

// Keep the rollup and its lock outside public_html on the Hostinger plan.
$directory = dirname(__DIR__, 2) . '/.raah-analytics';
$path = $directory . '/daily.json';
if (!is_dir($directory) && !@mkdir($directory, 0700) && !is_dir($directory)) {
    http_response_code(503);
    exit;
}

$lock = @fopen($directory . '/daily.lock', 'c');
if ($lock === false || !flock($lock, LOCK_EX)) {
    http_response_code(503);
    exit;
}

$temporary = false;
try {
    $counts = is_file($path) ? json_decode((string) file_get_contents($path), true) : [];
    if (!is_array($counts)) {
        throw new RuntimeException('Unable to read daily counters');
    }
    $day = gmdate('Y-m-d');
    $counts[$day][$event] = ($counts[$day][$event] ?? 0) + 1;

    $temporary = tempnam($directory, 'daily-');
    $json = json_encode($counts, JSON_PRETTY_PRINT) . "\n";
    if ($temporary === false
        || file_put_contents($temporary, $json) !== strlen($json)
        || !rename($temporary, $path)) {
        throw new RuntimeException('Unable to save daily counters');
    }
    http_response_code(204);
} catch (RuntimeException $error) {
    http_response_code(503);
} finally {
    if ($temporary !== false && is_file($temporary)) {
        unlink($temporary);
    }
    fclose($lock);
}
