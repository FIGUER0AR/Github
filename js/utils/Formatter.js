export function formatearPeso(onzas) {
    return `${Math.floor(onzas / 16)} lb ${onzas % 16} oz`;
}