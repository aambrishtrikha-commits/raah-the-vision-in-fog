<?php
declare(strict_types=1);

// WhatsApp crops wide cards to the centre in compact previews.
$whatsapp = stripos($_SERVER['HTTP_USER_AGENT'] ?? '', 'WhatsApp') !== false;
$file = __DIR__ . ($whatsapp ? '/raah-square-v2.jpg' : '/raah-vision-studio-v2.jpg');

header('Content-Type: image/jpeg');
header('Vary: User-Agent');
header('Cache-Control: private, no-store');
header('Content-Length: ' . filesize($file));
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'HEAD') {
    readfile($file);
}
