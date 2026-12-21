---
resumen: Simulador RPG web donde Laravel delega la lógica del juego a una base de conocimiento en SWI-Prolog: qué misiones puede aceptar cada personaje y cómo termina cada combate.
---
<!-- Redactado a partir del código del repositorio (el README es la plantilla por defecto de Laravel). -->

## Cómo funciona

1. Una vista Blade muestra tres selectores: **personaje**, **misión** y **enemigo**. Con JavaScript, la ficha de cada uno (nivel, vida, arma, inventario, dificultad, XP) se actualiza al instante mientras se elige.
2. Al enviar, `JuegoController` valida la selección contra listas cerradas (`Rule::in`) y arma la consulta `consulta_juego(Personaje, Mision, Enemigo)`.
3. Laravel ejecuta **SWI-Prolog** por línea de comandos (`swipl -q -s juego.pl -g ... -t halt`), con los argumentos escapados con `escapeshellarg`.
4. La respuesta de Prolog se separa en **resultado de misión** y **resultado de combate**, y cada parte se clasifica como éxito, advertencia o fallo para mostrarla en el "Reporte de batalla".

## Base de conocimiento

Los datos del juego son hechos de Prolog en `storage/app/prolog/juego.pl`.

| Personaje | Nivel | Vida | Inventario |
| :--- | :---: | :---: | :--- |
| Elara | 5 | 100 | espada, escudo, poción |
| Kael | 3 | 80 | arco, flechas |
| Rin | 7 | 120 | varita, grimorio, poción, amuleto |
| Makise | 4 | 90 | espada |
| Lyra | 6 | 110 | varita |
| Gojo | 2 | 60 | arco |

| Misión | Dificultad | XP | Requiere |
| :--- | :---: | :---: | :--- |
| Bosque de Sombras | 2 | 50 | — |
| Cueva del Dragón | 5 | 120 | escudo, poción |
| Torre Arcana | 7 | 200 | grimorio, escudo |

Enemigos: **Slime** (vida 15), **Onix** (vida 200) y **Dragon** (vida 500). Daño por arma: espada 90, arco 100 y varita 120.

## Reglas principales

- `puede_aceptar/2`: el nivel del personaje debe ser mayor o igual a la dificultad de la misión.
- `cumple_requisitos/2` y `requisitos_faltantes/3`: usan `forall` y `findall` para comprobar el inventario y listar los objetos que faltan.
- `arma_principal/3` y `poder_ataque/2`: obtienen el daño a partir del arma del inventario.
- `simular_ataque/3` y `simular_ataque_conjunto/3`: comparan el daño con la vida del enemigo, en ataque individual o entre dos personajes.
- `xp_acumulada/2` y `sumar_niveles/2`: recursión sobre números y listas.
- `conjugar_verbo/5`: concordancia gramatical (tiempo, persona y número) para redactar mensajes como "fue derrotado" o "hicieron 190 daño".

## La consulta del juego

`consulta_juego/3` decide el resultado en tres pasos:

1. Si el nivel no alcanza la dificultad: *"no tiene nivel suficiente para la misión"*.
2. Si faltan objetos requeridos: *"no cumple los requisitos… Le falta: …"*.
3. Si no, acepta la misión y simula el combate con el arma principal: el enemigo es derrotado o sobrevive.

**Ejemplos con los datos del juego**

- Kael · Bosque de Sombras · Slime: misión aceptada por 50 XP; el arco hace 100 de daño y el Slime es derrotado.
- Elara · Cueva del Dragón · Onix: misión aceptada (nivel 5, tiene escudo y poción); la espada hace 90 de daño y Onix sobrevive.
- Rin · Torre Arcana: nivel suficiente, pero no cumple los requisitos porque le falta el escudo.

## Integración Laravel ↔ Prolog

La lógica de negocio vive solo en Prolog; Laravel se encarga de la interfaz, la validación y de interpretar la salida. Separar responsabilidades así permite cambiar reglas del juego sin tocar PHP. Como la consulta se ejecuta como proceso externo, el servidor necesita SWI-Prolog instalado.

## Stack

Laravel y PHP (rutas, controlador y validación), Blade y Bootstrap 5 para la interfaz, JavaScript para la vista previa dinámica, y SWI-Prolog como motor de reglas.
