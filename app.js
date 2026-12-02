document.addEventListener('DOMContentLoaded', () => {
    const countInput = document.getElementById('count');
    const generateButton = document.getElementById('generateFields');
    const nameFields = document.getElementById('nameFields');

    if (!countInput || !generateButton || !nameFields) return;

    function buildFields() {
        const count = Number.parseInt(countInput.value, 10);
        if (!Number.isInteger(count) || count < 2 || count > 64) {
            alert('Elige un número entre 2 y 64.');
            return;
        }

        const previous = [...nameFields.querySelectorAll('input')].map(input => input.value);
        nameFields.innerHTML = '';

        for (let i = 0; i < count; i++) {
            const label = document.createElement('label');
            label.className = 'name-field';
            label.textContent = `Jugador ${i + 1}`;

            const input = document.createElement('input');
            input.type = 'text';
            input.name = 'names[]';
            input.maxLength = 40;
            input.required = true;
            input.placeholder = `Nombre del jugador ${i + 1}`;
            input.value = previous[i] || '';

            label.appendChild(input);
            nameFields.appendChild(label);
        }
    }

    generateButton.addEventListener('click', buildFields);
    countInput.addEventListener('change', buildFields);
});
