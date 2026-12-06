export function formatDate(text) {
    const date = new Date(text.replace(' ', 'T') + 'Z');
    return date.toLocaleString('pl-PL', {
        dateStyle: 'short',
        timeStyle: 'short',
    });
}

export function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}