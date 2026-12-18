export default class TimeUtils {
    private static readonly _SECONDS_PER_MINUTE: number = 60;
    private static readonly _CLOCK_DIGITS: number = 2;

    public static FormatClock(seconds: number): string {
        const totalSeconds = Math.max(0, Math.round(seconds));
        const minutes = Math.floor(totalSeconds / TimeUtils._SECONDS_PER_MINUTE);
        const remainder = totalSeconds % TimeUtils._SECONDS_PER_MINUTE;
        return `${TimeUtils._Pad(minutes)}:${TimeUtils._Pad(remainder)}`;
    }

    private static _Pad(value: number): string {
        return String(value).padStart(TimeUtils._CLOCK_DIGITS, '0');
    }
}
