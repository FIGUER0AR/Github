export function formatearPeso(onzas) {
    return `${Math.floor(onzas / 16)} lb ${onzas % 16} oz`;
}

// Escapa los caracteres especiales de HTML para poder usar texto del usuario con innerHTML.
export function escaparHTML(valor) {
    return String(valor)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
