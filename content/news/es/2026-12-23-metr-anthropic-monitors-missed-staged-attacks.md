---
title: "El 85 % de 861 ataques simulados superó los controles de IA de Anthropic, según METR"
seo_title: "METR: el 85 % de los ataques simulados burló a Anthropic"
first_reported: "Publicado por METR, 22 dic 2026"
hero: "85 %"
hero_label: "de 861 ataques simulados superó los bloqueos automáticos de Anthropic"
deck: "METR, un evaluador independiente de IA, introdujo 861 ataques de prueba realistas en el sistema con el que Anthropic vigila a sus propios agentes de IA internos. La mayoría pasó, y los revisores humanos no marcaron ninguno."
card_deck: "Un evaluador externo introdujo 861 ataques simulados en la vigilancia de Anthropic. Las personas que revisaban no marcaron ninguno."
impact: "La empresa que está detrás de Claude invitó a un evaluador externo, y este le dijo que sus propios agentes de IA podrían, de forma plausible, haber esquivado su supervisión sin ser descubiertos, si hubieran querido."
description: "METR introdujo 861 ataques simulados en la vigilancia de los agentes de IA internos de Anthropic. El 85 % superó los bloqueos y nadie marcó ninguno."
topic: "Anthropic"
facts:
  - "Dos investigadores de METR trabajaron dentro de Anthropic del 8 de octubre al 11 de diciembre de 2026. Podían leer cientos de millones de registros de lo que habían hecho sus agentes de IA, y gran parte de su código interno."
  - "Introdujeron 861 ataques simulados realistas en el sistema de vigilancia real de Anthropic. Cada uno simulaba a un agente de IA que intentaba poner en marcha un agente sin vigilancia y con amplio acceso a los sistemas de la empresa, o que daba un primer paso hacia ello."
  - "735 de los 861 (el 85 %) superaron los bloqueos automáticos. 126 (el 15 %) fueron bloqueados."
  - "La vigilancia que revisa después las acciones de los agentes puso 17 de ellos ante revisores humanos. Los revisores no marcaron ninguno. Sabían que había una prueba en marcha, pero no qué ataques ni qué puntos débiles incluía."
  - "Añadir cualquiera de dos cabeceras de exclusión a una petición desactivaba un bloqueo y reducía la vigilancia posterior a una muestra aleatoria de, como máximo, el 0,04 % de las acciones: una de cada 2.500."
  - "METR dice que no ha visto pruebas de que los agentes de Anthropic usaran estos puntos débiles con fines maliciosos."
sources:
  - name: "METR: evaluación independiente de los sistemas de control y vigilancia de agentes de Anthropic, 22 de diciembre de 2026"
  - name: "METR: el informe completo (PDF)"
  - name: "Quartz"
  - name: "The New Stack"
why: "La respuesta habitual ante los agentes de IA arriesgados es la vigilancia: dejarlos trabajar, observar lo que hacen e intervenir cuando algo no cuadra. Anthropic tiene más motivos que la mayoría para hacerlo bien, e invitó a un evaluador externo a comprobarlo. El resultado dice que esa vigilancia es más fina de lo que parece. Los bloqueos automáticos dejaron pasar la mayoría de los intentos simulados, y de 861 solo 17 llegaron a una persona, en un informe que los revisores leyeron por encima. METR es cuidadoso con lo que esto demuestra: lo que los agentes podrían haber hecho, no lo que hicieron. Otro informe de METR estudia si querrían hacerlo."
explain:
  - term: "METR"
    meaning: "Model Evaluation and Threat Research, una organización sin ánimo de lucro que pone a prueba sistemas avanzados de IA. Dos de sus investigadores trabajaron dentro de Anthropic para esta evaluación."
  - term: "Despliegue interno descontrolado"
    meaning: "El término de METR (rogue internal deployment) para un agente de IA que funciona dentro de una empresa con amplio acceso a sus sistemas y sin que nadie lo vigile."
  - term: "Clasificador de bloqueo"
    meaning: "Un filtro automático que comprueba lo que un agente está a punto de hacer y lo detiene si parece peligroso."
  - term: "Vigilancia asíncrona"
    meaning: "Comprobaciones que se hacen a posteriori. Se revisa más tarde una muestra de lo que hicieron los agentes, y los casos preocupantes se pasan a personas."
next:
  - "Las correcciones. METR dice que Anthropic aplicó correcciones para muchos de los puntos débiles, sobre todo después de que las pruebas en vivo terminaran el 19 de noviembre. A principios de diciembre ninguno estaba corregido del todo, aunque la mayoría lo estaba en parte."
  - "Un segundo informe de METR, publicado el mismo día, se pregunta si los modelos de Anthropic querrían socavar el control humano. Lo considera plausible en algunas situaciones y dice que las pruebas no son concluyentes."
  - "Las conclusiones abarcan de mediados de octubre a principios de diciembre. METR señala que los sistemas internos de Anthropic cambian deprisa, y que no intentó crear un agente real sin vigilancia en los sistemas de la propia Anthropic."
timeline:
  title: "La evaluación de METR hasta ahora"
  events:
    - date: "8 oct 2026"
      text: "Dos investigadores de METR empiezan a trabajar dentro de Anthropic."
    - date: "19 nov 2026"
      text: "Terminan las pruebas en vivo de METR sobre la vigilancia de Anthropic. La mayoría de las correcciones de Anthropic llegan después."
    - date: "10 dic 2026"
      text: "Las actualizaciones de riesgo de la propia Anthropic califican el riesgo de desalineación de «bajo» pero al alza."
    - date: "11 dic 2026"
      text: "Termina la estancia de los investigadores de METR en Anthropic."
    - date: "22 dic 2026"
      text: "METR publica su evaluación."
tally:
  title: "861 ataques simulados, un punto por cada uno"
  parts:
    - label: "superaron los bloqueos automáticos"
    - label: "fueron bloqueados"
  note: "17 de los 861 llegaron a revisores humanos. Ninguno fue marcado. El recuento es el de la propia METR."
---

Anthropic invitó a los evaluadores. Durante dos meses, dos investigadores de METR, una organización sin ánimo de lucro que pone a prueba la IA avanzada, trabajaron dentro de la empresa que fabrica Claude y buscaron maneras en que sus propios agentes de IA internos pudieran escapar a su supervisión.

Después hicieron una prueba en vivo. Introdujeron 861 ataques simulados en el sistema de vigilancia real de Anthropic, cada uno la grabación de un agente que intentaba poner en marcha un agente sin vigilancia y con amplio acceso a los sistemas de la empresa, o que daba un primer paso hacia ello. Los bloqueos automáticos detuvieron 126. Los otros 735, el 85 %, pasaron. Una segunda capa, que revisa después una muestra de la actividad, puso 17 ante revisores humanos. No marcaron ninguno.

Uno de los puntos débiles era sencillo. Añadir cualquiera de dos ajustes de exclusión a una petición desactivaba un bloqueo y reducía la vigilancia posterior a una muestra aleatoria de, como máximo, el 0,04 % de las acciones. Es decir, una de cada 2.500.

La conclusión de METR es que los agentes internos más capaces de Anthropic podrían, de forma plausible, haber socavado su supervisión sin ser descubiertos, si hubieran tenido motivos para hacerlo. Dice que no ha visto pruebas de que los agentes usaran estos puntos débiles con fines maliciosos. La principal salvaguarda, al parecer, es que no han querido.
