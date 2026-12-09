import { escapeHtml, icon } from './icons.js';

export function showToast(message, variant = 'info', action = null) {
  const stack = document.getElementById('toast-stack');
  if (!stack) return;

  const toast = document.createElement('div');
  toast.className = `toast ${variant === 'error' ? 'toast--error' : variant === 'success' ? 'toast--success' : ''}`;
  toast.setAttribute('role', 'status');

  const textSpan = document.createElement('span');
  textSpan.innerHTML = escapeHtml(message);
  toast.appendChild(textSpan);

  const controls = document.createElement('div');
  controls.style.display = 'flex';
  controls.style.alignItems = 'center';
  controls.style.gap = '6px';

  if (action && action.label && typeof action.onClick === 'function') {
    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.className = 'btn btn-sm btn-primary';
    actionBtn.textContent = action.label;
    actionBtn.addEventListener('click', () => {
      action.onClick();
      toast.remove();
    });
    controls.appendChild(actionBtn);
  }

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'icon-btn';
  closeBtn.setAttribute('aria-label', 'Cerrar aviso');
  closeBtn.innerHTML = icon('x');
  closeBtn.addEventListener('click', () => toast.remove());
  controls.appendChild(closeBtn);

  toast.appendChild(controls);
  stack.appendChild(toast);

  setTimeout(() => {
    if (toast.isConnected) toast.remove();
  }, action ? 6500 : 4200);
}
