<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Database;
use App\Helpers\Response;
use App\Middleware\Auth;

final class ReportController
{
    private static function dateRange(): array
    {
        $from = $_GET['from'] ?? date('Y-m-01');
        $to = $_GET['to'] ?? date('Y-m-d');
        return [$from, $to];
    }

    /** Bill count, gross/stone/net weight by purity, amount paid — for a date range. */
    public static function summary(): void
    {
        $user = Auth::user();
        $pdo = Database::connection();
        $branchId = Auth::resolveViewBranchId($user, isset($_GET['branch_id']) ? (int) $_GET['branch_id'] : null);
        [$from, $to] = self::dateRange();

        $where = ['bi.bill_date BETWEEN ? AND ?', "bi.status = 'active'"];
        $params = [$from, $to];
        if ($branchId) {
            $where[] = 'bi.branch_id = ?';
            $params[] = $branchId;
        }
        $whereSql = implode(' AND ', $where);

        $totals = $pdo->prepare(
            "SELECT COUNT(DISTINCT bi.id) AS bill_count,
                    COALESCE(SUM(bi.final_amount),0) AS total_amount,
                    COALESCE(SUM(bi.total_gross_weight),0) AS gross_weight,
                    COALESCE(SUM(bi.total_stone_weight),0) AS stone_weight,
                    COALESCE(SUM(bi.total_net_weight),0) AS net_weight
             FROM bills bi WHERE $whereSql"
        );
        $totals->execute($params);

        $byPurity = $pdo->prepare(
            "SELECT it.purity, COUNT(*) AS item_count,
                    SUM(it.gross_weight) AS gross_weight, SUM(it.stone_weight) AS stone_weight,
                    SUM(it.net_weight) AS net_weight, SUM(it.amount) AS amount
             FROM bill_items it JOIN bills bi ON bi.id = it.bill_id
             WHERE $whereSql GROUP BY it.purity"
        );
        $byPurity->execute($params);

        Response::ok([
            'from' => $from, 'to' => $to,
            'totals' => $totals->fetch(),
            'by_purity' => $byPurity->fetchAll(),
        ]);
    }

    public static function monthly(): void
    {
        $user = Auth::user();
        $pdo = Database::connection();
        $branchId = Auth::resolveViewBranchId($user, isset($_GET['branch_id']) ? (int) $_GET['branch_id'] : null);
        $months = max(1, min(24, (int) ($_GET['months'] ?? 12)));

        $where = ["bi.status = 'active'", 'bi.bill_date >= DATE_SUB(CURDATE(), INTERVAL ? MONTH)'];
        $params = [$months];
        if ($branchId) {
            $where[] = 'bi.branch_id = ?';
            $params[] = $branchId;
        }
        $whereSql = implode(' AND ', $where);

        $stmt = $pdo->prepare(
            "SELECT DATE_FORMAT(bi.bill_date, '%Y-%m') AS month, COUNT(*) AS bill_count,
                    SUM(bi.final_amount) AS total_amount, SUM(bi.total_net_weight) AS net_weight
             FROM bills bi WHERE $whereSql GROUP BY month ORDER BY month"
        );
        $stmt->execute($params);
        Response::ok(['rows' => $stmt->fetchAll()]);
    }

    /** Branch-vs-branch comparison (viewable by all authenticated users). */
    public static function branchComparison(): void
    {
        Auth::user();
        [$from, $to] = self::dateRange();
        $pdo = Database::connection();
        $stmt = $pdo->prepare(
            "SELECT b.id AS branch_id, b.name AS branch_name, COUNT(bi.id) AS bill_count,
                    COALESCE(SUM(bi.final_amount),0) AS total_amount,
                    COALESCE(SUM(bi.total_net_weight),0) AS net_weight
             FROM branches b
             LEFT JOIN bills bi ON bi.branch_id = b.id AND bi.status='active' AND bi.bill_date BETWEEN ? AND ?
             GROUP BY b.id ORDER BY b.is_main DESC, b.name"
        );
        $stmt->execute([$from, $to]);
        Response::ok(['rows' => $stmt->fetchAll()]);
    }

    public static function cancelledAndEdited(): void
    {
        $user = Auth::user();
        $pdo = Database::connection();
        $branchId = Auth::resolveViewBranchId($user, isset($_GET['branch_id']) ? (int) $_GET['branch_id'] : null);
        [$from, $to] = self::dateRange();

        $where = ['bi.bill_date BETWEEN ? AND ?'];
        $params = [$from, $to];
        if ($branchId) {
            $where[] = 'bi.branch_id = ?';
            $params[] = $branchId;
        }
        $whereSql = implode(' AND ', $where);

        $cancelled = $pdo->prepare(
            "SELECT bi.id, bi.bill_no, bi.bill_date, bi.final_amount, bi.cancel_reason, bi.cancelled_at, u.name AS cancelled_by
             FROM bills bi LEFT JOIN users u ON u.id = bi.cancelled_by
             WHERE bi.status='cancelled' AND $whereSql ORDER BY bi.cancelled_at DESC"
        );
        $cancelled->execute($params);

        $edited = $pdo->prepare(
            "SELECT bi.id, bi.bill_no, bi.bill_date, bi.calculated_total, bi.final_amount, bi.amount_edited_at, u.name AS edited_by
             FROM bills bi LEFT JOIN users u ON u.id = bi.amount_edited_by
             WHERE bi.amount_edited=1 AND $whereSql ORDER BY bi.amount_edited_at DESC"
        );
        $edited->execute($params);

        Response::ok(['cancelled' => $cancelled->fetchAll(), 'edited' => $edited->fetchAll()]);
    }

    public static function customerReport(int $customerId): void
    {
        CustomerController::history($customerId);
    }

    public static function customerBills(): void
    {
        $user = Auth::user();
        $pdo = Database::connection();
        $branchId = Auth::resolveViewBranchId($user, isset($_GET['branch_id']) && $_GET['branch_id'] !== '' ? (int) $_GET['branch_id'] : null);
        $customerId = isset($_GET['customer_id']) && $_GET['customer_id'] !== '' ? (int) $_GET['customer_id'] : null;
        $q = trim((string) ($_GET['q'] ?? ''));

        $where = ["bi.status = 'active'"];
        $params = [];
        if ($branchId) {
            $where[] = 'bi.branch_id = ?';
            $params[] = $branchId;
        }
        if ($customerId) {
            $where[] = 'bi.customer_id = ?';
            $params[] = $customerId;
        }
        if ($q !== '') {
            $where[] = '(c.name LIKE ? OR c.mobile LIKE ? OR c.aqg_no LIKE ?)';
            $like = "%$q%";
            array_push($params, $like, $like, $like);
        }
        if (!empty($_GET['from']) && !empty($_GET['to'])) {
            $where[] = 'bi.bill_date BETWEEN ? AND ?';
            array_push($params, $_GET['from'] . ' 00:00:00', $_GET['to'] . ' 23:59:59');
        }

        $whereSql = implode(' AND ', $where);
        $stmt = $pdo->prepare(
            "SELECT bi.id, bi.bill_no, bi.bill_date, bi.total_gross_weight, bi.total_stone_weight,
                    bi.total_net_weight, bi.final_amount, bi.status,
                    b.name AS branch_name,
                    c.id AS customer_id, c.aqg_no, c.name AS customer_name, c.mobile AS customer_mobile
             FROM bills bi
             LEFT JOIN branches b ON b.id = bi.branch_id
             LEFT JOIN customers c ON c.id = bi.customer_id
             WHERE $whereSql
             ORDER BY bi.bill_date DESC
             LIMIT 200"
        );
        $stmt->execute($params);
        $bills = $stmt->fetchAll();

        $totalAmount = 0.0;
        $totalNet = 0.0;
        foreach ($bills as $b) {
            $totalAmount += (float) $b['final_amount'];
            $totalNet += (float) $b['total_net_weight'];
        }

        Response::ok([
            'bills' => $bills,
            'totals' => [
                'count' => count($bills),
                'total_amount' => round($totalAmount, 2),
                'total_net_weight' => round($totalNet, 3),
            ],
        ]);
    }

    /** CSV export (opens in Excel) for the bill list under the given filters. */
    public static function exportCsv(): void
    {
        $user = Auth::user();
        $pdo = Database::connection();
        $branchId = Auth::resolveViewBranchId($user, isset($_GET['branch_id']) ? (int) $_GET['branch_id'] : null);
        [$from, $to] = self::dateRange();

        $where = ['bi.bill_date BETWEEN ? AND ?'];
        $params = [$from, $to];
        if ($branchId) {
            $where[] = 'bi.branch_id = ?';
            $params[] = $branchId;
        }
        $whereSql = implode(' AND ', $where);

        $stmt = $pdo->prepare(
            "SELECT bi.bill_no, bi.bill_date, b.name AS branch, c.name AS customer, c.mobile,
                    bi.total_gross_weight, bi.total_stone_weight, bi.total_net_weight,
                    bi.calculated_total, bi.final_amount, bi.status
             FROM bills bi JOIN branches b ON b.id=bi.branch_id JOIN customers c ON c.id=bi.customer_id
             WHERE $whereSql ORDER BY bi.bill_date"
        );
        $stmt->execute($params);

        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="bills_' . $from . '_to_' . $to . '.csv"');
        echo "\xEF\xBB\xBF"; // UTF-8 BOM so Tamil/Excel render correctly
        $out = fopen('php://output', 'w');
        fputcsv($out, ['Bill No', 'Date', 'Branch', 'Customer', 'Mobile', 'Gross Wt', 'Stone Wt', 'Net Wt', 'Calculated', 'Final Amount', 'Status']);
        foreach ($stmt as $row) {
            fputcsv($out, $row);
        }
        fclose($out);
        exit;
    }

    /** Consolidated Head Office Overview Dashboard data (admin only). */
    public static function headOfficeDashboard(): void
    {
        $user = Auth::user();
        Auth::requireAdmin($user);
        $pdo = Database::connection();

        $branchId = isset($_GET['branch_id']) && $_GET['branch_id'] !== '' ? (int) $_GET['branch_id'] : null;
        [$from, $to] = self::dateRange();
        $months = max(1, min(24, (int) ($_GET['months'] ?? 6)));

        // 1. Period totals
        $where = ['bi.bill_date BETWEEN ? AND ?', "bi.status = 'active'"];
        $params = [$from, $to];
        if ($branchId) {
            $where[] = 'bi.branch_id = ?';
            $params[] = $branchId;
        }
        $whereSql = implode(' AND ', $where);

        $totalsStmt = $pdo->prepare(
            "SELECT COUNT(DISTINCT bi.id) AS bill_count,
                    COALESCE(SUM(bi.final_amount), 0) AS total_amount,
                    COALESCE(SUM(bi.total_gross_weight), 0) AS gross_weight,
                    COALESCE(SUM(bi.total_stone_weight), 0) AS stone_weight,
                    COALESCE(SUM(bi.total_net_weight), 0) AS net_weight
             FROM bills bi WHERE $whereSql"
        );
        $totalsStmt->execute($params);
        $periodTotals = $totalsStmt->fetch();

        if ($branchId) {
            $custStmt = $pdo->prepare(
                "SELECT COUNT(DISTINCT c.id) FROM customers c
                 WHERE c.home_branch_id = ?
                    OR EXISTS (SELECT 1 FROM bills b WHERE b.customer_id = c.id AND b.branch_id = ? AND b.status = 'active')"
            );
            $custStmt->execute([$branchId, $branchId]);
        } else {
            $custStmt = $pdo->query("SELECT COUNT(*) FROM customers");
        }
        $periodTotals['customer_count'] = (int) $custStmt->fetchColumn();

        // 2. Today's summary
        $todayWhere = ['bi.bill_date = CURDATE()', "bi.status = 'active'"];
        $todayParams = [];
        if ($branchId) {
            $todayWhere[] = 'bi.branch_id = ?';
            $todayParams[] = $branchId;
        }
        $todayStmt = $pdo->prepare(
            "SELECT COUNT(DISTINCT bi.id) AS bill_count,
                    COALESCE(SUM(bi.final_amount), 0) AS total_amount,
                    COALESCE(SUM(bi.total_net_weight), 0) AS net_weight
             FROM bills bi WHERE " . implode(' AND ', $todayWhere)
        );
        $todayStmt->execute($todayParams);
        $todayTotals = $todayStmt->fetch();

        // 3. Branch-wise performance (all active branches for comparison)
        $branchPerfStmt = $pdo->prepare(
            "SELECT b.id AS branch_id, b.code AS branch_code, b.name AS branch_name, b.is_main,
                    COUNT(DISTINCT bi.id) AS bill_count,
                    COALESCE(SUM(bi.final_amount), 0) AS total_amount,
                    COALESCE(SUM(bi.total_gross_weight), 0) AS gross_weight,
                    COALESCE(SUM(bi.total_stone_weight), 0) AS stone_weight,
                    COALESCE(SUM(bi.total_net_weight), 0) AS net_weight,
                    COUNT(DISTINCT bi.customer_id) AS customer_count
             FROM branches b
             LEFT JOIN bills bi ON bi.branch_id = b.id AND bi.status = 'active' AND bi.bill_date BETWEEN ? AND ?
             WHERE b.is_active = 1
             GROUP BY b.id, b.code, b.name, b.is_main
             ORDER BY b.is_main DESC, b.name ASC"
        );
        $branchPerfStmt->execute([$from, $to]);
        $branchPerf = $branchPerfStmt->fetchAll();

        // 4. Monthly branch performance
        $mWhere = ["bi.status = 'active'", 'bi.bill_date >= DATE_SUB(DATE_FORMAT(CURDATE(), "%Y-%m-01"), INTERVAL ? MONTH)'];
        $mParams = [$months - 1];
        if ($branchId) {
            $mWhere[] = 'bi.branch_id = ?';
            $mParams[] = $branchId;
        }
        $monthlyStmt = $pdo->prepare(
            "SELECT DATE_FORMAT(bi.bill_date, '%Y-%m') AS month,
                    bi.branch_id,
                    b.name AS branch_name,
                    COUNT(*) AS bill_count,
                    COALESCE(SUM(bi.final_amount), 0) AS total_amount,
                    COALESCE(SUM(bi.total_net_weight), 0) AS net_weight
             FROM bills bi
             JOIN branches b ON b.id = bi.branch_id
             WHERE " . implode(' AND ', $mWhere) . "
             GROUP BY month, bi.branch_id, b.name
             ORDER BY month ASC, bi.branch_id ASC"
        );
        $monthlyStmt->execute($mParams);
        $monthlyByBranch = $monthlyStmt->fetchAll();

        // 5. Purity-wise purchase summary
        $purityStmt = $pdo->prepare(
            "SELECT it.purity, COUNT(*) AS item_count,
                    COALESCE(SUM(it.gross_weight), 0) AS gross_weight,
                    COALESCE(SUM(it.stone_weight), 0) AS stone_weight,
                    COALESCE(SUM(it.net_weight), 0) AS net_weight,
                    COALESCE(SUM(it.amount), 0) AS amount
             FROM bill_items it
             JOIN bills bi ON bi.id = it.bill_id
             WHERE $whereSql
             GROUP BY it.purity
             ORDER BY net_weight DESC"
        );
        $purityStmt->execute($params);
        $byPurity = $purityStmt->fetchAll();

        // 6. Business Insights (derived from actual branch & purity data)
        $topBranch = null;
        $mostActiveBranch = null;
        foreach ($branchPerf as $bp) {
            if ($branchId && (int) $bp['branch_id'] !== $branchId) {
                continue;
            }
            if ((float) $bp['total_amount'] > 0 && ($topBranch === null || (float) $bp['total_amount'] > (float) $topBranch['total_amount'])) {
                $topBranch = $bp;
            }
            if ((int) $bp['bill_count'] > 0 && ($mostActiveBranch === null || (int) $bp['bill_count'] > (int) $mostActiveBranch['bill_count'])) {
                $mostActiveBranch = $bp;
            }
        }
        $bestPurity = count($byPurity) > 0 ? $byPurity[0]['purity'] : null;

        // 7. Recent Bills
        $rWhere = ["bi.status = 'active'"];
        $rParams = [];
        if ($branchId) {
            $rWhere[] = 'bi.branch_id = ?';
            $rParams[] = $branchId;
        }
        $recentStmt = $pdo->prepare(
            "SELECT bi.id, bi.bill_no, bi.branch_id, b.name AS branch_name,
                    c.id AS customer_id, c.name AS customer_name,
                    bi.bill_date, bi.created_at, bi.total_net_weight, bi.final_amount, bi.status
             FROM bills bi
             JOIN branches b ON b.id = bi.branch_id
             JOIN customers c ON c.id = bi.customer_id
             WHERE " . implode(' AND ', $rWhere) . "
             ORDER BY bi.bill_date DESC, bi.id DESC
             LIMIT 5"
        );
        $recentStmt->execute($rParams);
        $recentBills = $recentStmt->fetchAll();

        Response::ok([
            'from' => $from,
            'to' => $to,
            'period_totals' => $periodTotals,
            'today_totals' => $todayTotals,
            'branch_performance' => $branchPerf,
            'monthly_by_branch' => $monthlyByBranch,
            'by_purity' => $byPurity,
            'insights' => [
                'top_branch' => $topBranch ? $topBranch['branch_name'] : null,
                'most_active_branch' => $mostActiveBranch ? $mostActiveBranch['branch_name'] : null,
                'best_purity' => $bestPurity ? ($bestPurity . ' Gold') : null,
            ],
            'recent_bills' => $recentBills,
        ]);
    }
}
