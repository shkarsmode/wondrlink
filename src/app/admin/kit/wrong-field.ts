/** Brings the first wrong field in front of the eyes. On a phone it is often out of sight, and then the button seems dead. */
export function showWrongField(form: HTMLElement): void {
    const field = form.querySelector<HTMLElement>('[formcontrolname].ng-invalid');

    field?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    (field?.querySelector<HTMLElement>('[contenteditable]') ?? field)?.focus({ preventScroll: true });
}
