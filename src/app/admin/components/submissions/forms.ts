import { spoken } from '../../kit/text';
import { FormType, Submission } from '../../services/submission.service';

/** The forms of wondrvoices.com, named as in the emails about them. They all come as `custom`, with the name of the form among the answers. */
export const SITE_FORMS: Readonly<Record<string, string>> = {
    'clinic-cards': 'Cards for a clinic or group',
    'sponsor': 'Sponsoring blank cards',
    'larger-sponsorship': 'Planning a larger sponsorship',
    'print-cards': 'Sponsoring printed cards',
    'card-station': 'Hosting a card station',
    'studio': 'Card sessions at a studio',
    'school-chapter': 'Cards at a school',
    'faith': 'Cards with a faith community',
    'volunteer': 'Volunteering',
    'ambassador': 'Ambassador application',
    'partner': 'Getting involved',
    'write-back': 'Writing back',
    'share-card': 'Card from someone under 18',
};

/** The forms the site had before December 2026. */
export const OLD_FORMS: Readonly<Record<string, string>> = {
    [FormType.GetInvolved]: 'Get involved',
    [FormType.JoinSpot]: 'Join a spot',
    [FormType.Contact]: 'Contact',
};

/** The questions in the order they are read. An answer that is not here goes last, under its own name. */
const QUESTIONS: Readonly<Record<string, string>> = {
    contactPerson: 'Name',
    firstName: 'First name',
    lastName: 'Last name',
    fullName: 'Full name',
    role: 'Role',
    organizationName: 'Organization',
    organizationType: 'Type of organization',
    placeType: 'Type of place',
    email: 'Email',
    parentEmail: 'Parent or guardian\'s email',
    phone: 'Phone',
    shipping: 'Where we ship the cards',
    city: 'City',
    region: 'State or region',
    country: 'Country',
    address: 'Address',
    where: 'Cities or regions',
    spot: 'Spot',
    age: 'Age group',
    help: 'Wants to help with',
    start: 'Would like to',
    prayer: 'Would pray for people who ask',
    source: 'Heard about us from',
    ages: 'Who takes the classes',
    count: 'How many cards',
    often: 'How often',
    cardKind: 'Cards they can accept',
    prayerCards: 'Cards with a prayer',
    pack: 'Pack',
    cards: 'Cards',
    credit: 'Credit on the card',
    color: 'Color',
    placement: 'Who will share the cards',
    shipTo: 'Mailing address',
    subject: 'Subject',
    message: 'Message',
    consent: 'Agreed to be contacted',
    confirm: 'Agreed to how the cards are printed',
    share: 'Words may be shared anonymously',
};

const PICTURES: Readonly<Record<string, string>> = {
    cardUrl: 'The card as the sponsor saw it',
    logoUrl: 'Logo',
    photoUrl: 'Photo',
};

/** What the form adds for itself: the screen shows it in other places. */
const SERVICE = new Set(['form', 'submissionCategory', 'sourcePage', 'voiceId']);

const text = (value: unknown): string => {
    if (typeof value === 'boolean') return value ? 'Yes' : 'No';
    if (Array.isArray(value)) return value.map(text).filter(Boolean).join(', ');
    if (value && typeof value === 'object') return JSON.stringify(value);
    return String(value ?? '').trim();
};

export const answer = (submission: Submission, name: string): string => text(submission.data?.[name]);

export function titleOf(submission: Submission): string {
    const form = answer(submission, 'form');
    return SITE_FORMS[form] ?? OLD_FORMS[submission.formType] ?? spoken(form || submission.formType);
}

export function personOf(submission: Submission): string {
    const parts = [answer(submission, 'firstName'), answer(submission, 'lastName')].filter(Boolean).join(' ');
    return answer(submission, 'contactPerson') || answer(submission, 'fullName') || parts || answer(submission, 'organizationName') || 'No name';
}

export function answersOf(submission: Submission): readonly { label: string; value: string }[] {
    const given = Object.keys(submission.data ?? {}).filter((name) => !SERVICE.has(name) && !(name in PICTURES));
    const known = Object.keys(QUESTIONS).filter((name) => given.includes(name));

    return [...known, ...given.filter((name) => !known.includes(name))]
        .map((name) => ({ label: QUESTIONS[name] ?? spoken(name), value: answer(submission, name) }))
        .filter(({ value }) => value);
}

export function picturesOf(submission: Submission): readonly { label: string; url: string }[] {
    return Object.entries(PICTURES)
        .map(([name, label]) => ({ label, url: answer(submission, name) }))
        .filter(({ url }) => /^https?:\/\//.test(url));
}
