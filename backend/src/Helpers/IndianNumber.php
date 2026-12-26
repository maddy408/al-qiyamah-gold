<?php
declare(strict_types=1);

namespace App\Helpers;

final class IndianNumber
{
    private const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
        'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    private const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

    /** 1234567.50 -> "₹12,34,567.50" */
    public static function format(float $amount): string
    {
        $parts = explode('.', number_format($amount, 2, '.', ''));
        $intPart = $parts[0];
        $neg = str_starts_with($intPart, '-');
        $intPart = ltrim($intPart, '-');
        $last3 = substr($intPart, -3);
        $rest = substr($intPart, 0, -3);
        if ($rest !== '') {
            $rest = preg_replace('/\B(?=(\d{2})+(?!\d))/', ',', $rest);
            $formatted = $rest . ',' . $last3;
        } else {
            $formatted = $last3;
        }
        return ($neg ? '-' : '') . '₹' . $formatted . '.' . $parts[1];
    }

    /** 1234567.50 -> "Twelve Lakh Thirty Four Thousand Five Hundred Sixty Seven Rupees and Fifty Paise Only" */
    public static function toWords(float $amount): string
    {
        $amount = round($amount, 2);
        $rupees = (int) floor($amount);
        $paise = (int) round(($amount - $rupees) * 100);

        $words = trim(self::convertRupees($rupees));
        $result = ($words === '' ? 'Zero' : $words) . ' Rupees';
        if ($paise > 0) {
            $result .= ' and ' . trim(self::twoDigit($paise)) . ' Paise';
        }
        return $result . ' Only';
    }

    private static function convertRupees(int $n): string
    {
        if ($n === 0) {
            return '';
        }
        $crore = intdiv($n, 10000000);
        $n %= 10000000;
        $lakh = intdiv($n, 100000);
        $n %= 100000;
        $thousand = intdiv($n, 1000);
        $n %= 1000;
        $hundred = intdiv($n, 100);
        $n %= 100;

        $out = '';
        if ($crore) $out .= self::twoDigit($crore) . ' Crore ';
        if ($lakh) $out .= self::twoDigit($lakh) . ' Lakh ';
        if ($thousand) $out .= self::twoDigit($thousand) . ' Thousand ';
        if ($hundred) $out .= self::ONES[$hundred] . ' Hundred ';
        if ($n) $out .= ($hundred || $crore || $lakh || $thousand ? 'and ' : '') . self::twoDigit($n) . ' ';
        return trim($out);
    }

    private static function twoDigit(int $n): string
    {
        if ($n < 20) {
            return self::ONES[$n];
        }
        $tens = intdiv($n, 10);
        $ones = $n % 10;
        return trim(self::TENS[$tens] . ' ' . self::ONES[$ones]);
    }
}
