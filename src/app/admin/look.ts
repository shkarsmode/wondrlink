import { DOCUMENT } from '@angular/common';
import { DestroyRef, inject } from '@angular/core';

/** Gives the page the look of the panel (styles/admin.scss) while the component that calls it is on the screen. */
export function wearPanelLook(): void {
    const { body } = inject(DOCUMENT);

    body.classList.add('adm');
    inject(DestroyRef).onDestroy(() => body.classList.remove('adm'));
}
