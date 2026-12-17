export default class TextUtils {
    private static readonly _CAMEL_CASE: RegExp = /^[a-z][a-zA-Z0-9]*$/;
    private static readonly _WORD_BOUNDARIES: [RegExp, string][] = [
        [/([a-z])([A-Z0-9])/g, '$1 $2'],
        [/([0-9])([A-Za-z])/g, '$1 $2'],
        [/([A-Z]+)([A-Z][a-z])/g, '$1 $2'],
    ];
    private static readonly _ACRONYM: RegExp = /^[A-Z]{2,}$/;

    public static CamelCaseToSentence(text: string): string {
        if (!TextUtils._CAMEL_CASE.test(text)) return text;
        const spaced = TextUtils._WORD_BOUNDARIES.reduce(
            (result, [boundary, replacement]) => result.replace(boundary, replacement),
            text
        );
        const words = spaced.split(' ').map((word) => (TextUtils._ACRONYM.test(word) ? word : word.toLowerCase()));
        const sentence = words.join(' ');
        return sentence.charAt(0).toUpperCase() + sentence.slice(1);
    }
}
