# OPCG Tournament Manager

Aplicación sencilla en PHP para gestionar torneos de 3 rondas.

## Requisitos
- PHP 8.0 o superior
- Extensión PHP `mbstring` recomendada (para validar nombres con tildes)

## Cómo ejecutarlo
1. Descomprime la carpeta `opcg_tournament_manager`.
2. Colócala dentro de la carpeta pública de tu servidor PHP (por ejemplo `htdocs` en XAMPP).
3. Inicia Apache.
4. Abre `http://localhost/opcg_tournament_manager/`.

También puedes usar el servidor integrado de PHP desde esta carpeta:
`php -S localhost:8000`
y abrir `http://localhost:8000`.

## Reglas implementadas
- Tres rondas.
- Victoria: R1 = 25, R2 = 30, R3 = 35 puntos.
- Derrota: 0 puntos.
- Descanso por número impar: avanza a la siguiente ronda sin puntos.
- Emparejamientos aleatorios agrupados por puntuación acumulada.
- Se intenta evitar repetir enfrentamientos.
- Clasificación final por puntos, después por victorias y luego alfabéticamente.

## Nota
Esta versión guarda el torneo en la sesión del navegador/servidor. No utiliza MySQL y el estado puede perderse al cerrar la sesión o cambiar de navegador. Para usarlo en una tienda con varios dispositivos, conviene añadir una base de datos y autenticación.
