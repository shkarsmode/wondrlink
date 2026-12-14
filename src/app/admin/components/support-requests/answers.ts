import { spoken } from '../../kit/text';

/** The answers the form of the site offered. The server keeps their codes and chooses requests by them. */
const ANSWERS = {
    gender: {
        male: 'Male',
        female: 'Female',
        'prefer-not-to-say': 'Prefer not to say',
    },
    situation: {
        cancer: 'Cancer',
        loss: 'Loss of a loved one',
        'end-of-life': 'End of life care',
        'other-illness': 'Other serious illness',
    },
    whoNeedsSupport: {
        me: 'The person who wrote',
        'my-child': 'Their child',
        'someone-i-care-for': 'A loved one',
    },
    caregiverRelationship: {
        spouse: 'Spouse or partner',
        parent: 'Parent',
        sibling: 'Sibling',
        friend: 'Friend',
        'other-family': 'Child or other family',
        other: 'Other',
    },
    journeyStage: {
        'just-diagnosed': 'Just diagnosed',
        'starting-treatment': 'Starting treatment',
        'in-treatment': 'In the middle of treatment',
        'waiting-results': 'Waiting for results',
        'difficult-news': 'Got difficult news',
        'cancer-returned': 'Cancer returned',
        celebration: 'Celebrating a milestone',
        'in-hospital': 'In the hospital',
        recovery: 'Recovery at home',
        survivorship: 'Long-term survivorship',
        'recently-lost': 'Recently lost someone',
        'early-days': 'Navigating the early days',
        'new-normal': 'Finding a new normal',
        anniversary: 'Anniversary or milestone is near',
        holidays: 'Missing them during holidays',
        'honoring-memory': 'Honoring their memory',
        'hospice-start': 'Recently started hospice care',
        'quality-time': 'Comfort and quality time',
        'finding-peace': 'Finding peace and meaning',
        'celebrating-life': 'Celebrating life and memories',
        'supporting-family': 'Supporting family through this time',
        other: 'Other',
    },
} satisfies Record<string, Record<string, string>>;

export type Question = keyof typeof ANSWERS;

/** The answer in words. Old requests may have codes of their own. */
export function answerTo(question: Question, code: string | null | undefined): string {
    return (ANSWERS[question] as Record<string, string>)[code ?? ''] ?? spoken(code);
}

/** What a person may choose: the offered answers and the one that is there now, whatever it is. */
export function choicesFor(question: Question, code: string | null | undefined): [code: string, words: string][] {
    const offered: [string, string][] = Object.entries(ANSWERS[question]);
    return !code || code in ANSWERS[question] ? offered : [[code, spoken(code)], ...offered];
}
