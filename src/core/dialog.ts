import { t } from './i18n';

/** Shows a message inside the page. window.confirm and window.alert do nothing in sandboxed frames. */
function openDialog(message: string, buttons: { label: string; value: string; className: string }[]): Promise<string> {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'm-auto max-w-sm rounded-xl border border-border-warm bg-paper-card p-5 text-sm text-ink shadow-xl backdrop:bg-ink/40';
    const text = document.createElement('p');
    text.id = 'app-dialog-text';
    text.textContent = message;
    dialog.setAttribute('aria-labelledby', text.id);
    const row = document.createElement('div');
    row.className = 'mt-4 flex justify-end gap-2';
    for (const { label, value, className } of buttons) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.className = `rounded-lg px-3.5 py-2 text-xs font-semibold ${className}`;
      button.addEventListener('click', () => dialog.close(value));
      row.append(button);
    }
    dialog.append(text, row);
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(dialog.returnValue);
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}

export async function confirmDialog(message: string): Promise<boolean> {
  const answer = await openDialog(message, [
    { label: t('Hủy', 'Cancel'), value: '', className: 'border border-border-warm text-ink' },
    { label: t('Tiếp tục', 'Continue'), value: 'yes', className: 'bg-vermilion text-paper hover:bg-vermilion-dark' },
  ]);
  return answer === 'yes';
}

export async function noticeDialog(message: string): Promise<void> {
  await openDialog(message, [{ label: 'OK', value: '', className: 'bg-ink text-paper' }]);
}
