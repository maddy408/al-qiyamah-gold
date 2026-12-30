<?php
declare(strict_types=1);

require __DIR__ . '/../src/autoload.php';
$config = \App\Config::get();

use App\Controllers\AuthController;
use App\Controllers\BranchController;
use App\Controllers\UserController;
use App\Controllers\CustomerController;
use App\Controllers\BillController;
use App\Controllers\SyncController;
use App\Controllers\ReportController;
use App\Controllers\SettingsController;
use App\Controllers\PublicController;
use App\Controllers\FileController;
use App\Helpers\Response;

// ---- CORS (the React app runs on a different origin in dev; cookies are not used, so this is safe) ----
$allowedOrigin = $config['app']['frontend_url'];
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin === $allowedOrigin || ($config['app']['env'] === 'local')) {
    header('Access-Control-Allow-Origin: ' . ($origin ?: '*'));
}
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
header('Access-Control-Max-Age: 86400');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

set_exception_handler(function (Throwable $e) use ($config): void {
    error_log($e->getMessage() . "\n" . $e->getTraceAsString());
    Response::error($config['app']['env'] === 'local' ? $e->getMessage() : 'Server error', 500);
});

// ---- Parse request body ----
$method = $_SERVER['REQUEST_METHOD'];
$contentType = $_SERVER['CONTENT_TYPE'] ?? '';
$input = [];
if (str_contains($contentType, 'application/json')) {
    $raw = file_get_contents('php://input');
    $input = $raw ? (json_decode($raw, true) ?? []) : [];
} elseif (str_contains($contentType, 'multipart/form-data')) {
    $input = $_POST;
    if (isset($input['_json'])) {
        // Multipart requests that also carry a JSON payload (e.g. nested items[]) pack it into `_json`.
        $input = array_merge($input, json_decode($input['_json'], true) ?? []);
    }
} elseif ($method !== 'GET') {
    parse_str(file_get_contents('php://input'), $input);
}

// ---- Resolve path relative to this script's directory (works in a subfolder on cPanel too) ----
$basePath = PHP_SAPI === 'cli-server' ? '' : rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'])), '/');
$uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$path = substr($uri, strlen($basePath));
$path = '/' . trim($path, '/');

$routes = [
    ['POST', '#^/api/auth/login$#', fn() => AuthController::login($input)],
    ['POST', '#^/api/auth/logout$#', fn() => AuthController::logout()],
    ['GET', '#^/api/auth/me$#', fn() => AuthController::me()],
    ['POST', '#^/api/auth/change-password$#', fn() => AuthController::changePassword($input)],

    ['GET', '#^/api/branches$#', fn() => BranchController::list()],
    ['POST', '#^/api/branches$#', fn() => BranchController::create($input)],
    ['PUT', '#^/api/branches/(\d+)$#', fn($id) => BranchController::update((int) $id, $input)],

    ['GET', '#^/api/users$#', fn() => UserController::list()],
    ['POST', '#^/api/users$#', fn() => UserController::create($input)],
    ['PUT', '#^/api/users/(\d+)$#', fn($id) => UserController::update((int) $id, $input)],

    ['GET', '#^/api/customers$#', fn() => CustomerController::list()],
    ['GET', '#^/api/customers/export\.csv$#', fn() => CustomerController::exportCsv()],
    ['POST', '#^/api/customers/import$#', fn() => CustomerController::importCsv($input)],
    ['GET', '#^/api/customers/lookup/([0-9]{10})$#', fn($mobile) => CustomerController::findByMobile($mobile)],
    ['GET', '#^/api/customers/(\d+)/history$#', fn($id) => CustomerController::history((int) $id)],
    ['POST', '#^/api/customers/(\d+)/photos$#', fn($id) => CustomerController::uploadPhotos((int) $id)],
    ['GET', '#^/api/customers/(\d+)$#', fn($id) => CustomerController::get((int) $id)],
    ['POST', '#^/api/customers$#', fn() => CustomerController::create($input)],
    ['PUT', '#^/api/customers/(\d+)$#', fn($id) => CustomerController::update((int) $id, $input)],
    ['DELETE', '#^/api/customers/(\d+)$#', fn($id) => CustomerController::delete((int) $id)],

    ['POST', '#^/api/bills$#', fn() => BillController::create($input)],
    ['GET', '#^/api/bills$#', fn() => BillController::list()],
    ['GET', '#^/api/bills/([a-zA-Z0-9-]+)$#', fn($id) => BillController::get($id)],
    ['PUT', '#^/api/bills/(\d+)$#', fn($id) => BillController::update((int) $id, $input)],
    ['PUT', '#^/api/bills/(\d+)/amount$#', fn($id) => BillController::updateAmount((int) $id, $input)],
    ['POST', '#^/api/bills/(\d+)/photos$#', fn($id) => BillController::updatePhotos((int) $id, $input)],
    ['POST', '#^/api/bills/(\d+)/cancel$#', fn($id) => BillController::cancel((int) $id, $input)],
    ['DELETE', '#^/api/bills/(\d+)$#', fn($id) => BillController::delete((int) $id)],

    ['POST', '#^/api/sync/push$#', fn() => SyncController::push($input)],
    ['GET', '#^/api/sync/pull$#', fn() => SyncController::pull()],

    ['GET', '#^/api/reports/summary$#', fn() => ReportController::summary()],
    ['GET', '#^/api/reports/head-office-dashboard$#', fn() => ReportController::headOfficeDashboard()],
    ['GET', '#^/api/reports/monthly$#', fn() => ReportController::monthly()],
    ['GET', '#^/api/reports/branch-comparison$#', fn() => ReportController::branchComparison()],
    ['GET', '#^/api/reports/cancelled-edited$#', fn() => ReportController::cancelledAndEdited()],
    ['GET', '#^/api/reports/customer-bills$#', fn() => ReportController::customerBills()],
    ['GET', '#^/api/reports/export\.csv$#', fn() => ReportController::exportCsv()],

    ['GET', '#^/api/settings$#', fn() => SettingsController::list()],
    ['POST', '#^/api/settings$#', fn() => SettingsController::update($input)],
    ['GET', '#^/api/settings/audit-log$#', fn() => SettingsController::auditLog()],

    ['GET', '#^/api/public/branches$#', fn() => PublicController::branches()],
    ['GET', '#^/api/public/company$#', fn() => PublicController::companyInfo()],
    ['GET', '#^/api/public/rate$#', fn() => PublicController::todayRate()],
    ['POST', '#^/api/public/rate$#', fn() => PublicController::updateRate($input)],
    ['POST', '#^/api/public/enquiry$#', fn() => PublicController::submitEnquiry($input)],
    ['GET', '#^/api/public/enquiries$#', fn() => PublicController::enquiries()],

    ['GET', '#^/api/files/(.+)$#', fn($rel) => FileController::serve($rel)],
];

foreach ($routes as [$routeMethod, $pattern, $handler]) {
    if ($routeMethod !== $method) {
        continue;
    }
    if (preg_match($pattern, $path, $matches)) {
        array_shift($matches);
        $handler(...$matches);
        exit;
    }
}

Response::error('Not found', 404);
