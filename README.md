# Спецификация YAML-формата сценариев Intentions

Документ описывает структуру сценария, правила подбора участников и связь YAML с текстами локализации FTL.

## Содержание
- [1. Структура файла](#1-структура-файла)
- [2. Поля сценария, участника и намерения](#2-поля-сценария-участника-и-намерения)
  - [Ссылки на слоты и ключи FTL](#ссылки-на-слоты-и-ключи-ftl)
- [3. Веса, обязательность и пропуск](#3-веса-обязательность-и-пропуск)
  - [3.1 Веса сценария и намерения (`weight`)](#31-веса-сценария-и-намерения-weight)
  - [3.2 Обязательность `required` и пропуск участника `skipChance`](#32-обязательность-required-и-пропуск-участника-skipchance)
- [4. Прямые условия участника — `entries`](#4-прямые-условия-участника--entries)
  - [Операторы и примеры записи](#операторы-и-примеры-записи)
- [5. Межслотовые условия — `preEntries`](#5-межслотовые-условия--preentries)
- [6. Общие условия раунда — `globalEntries`](#6-общие-условия-раунда--globalentries)
  - [Пример сценария](#пример-сценария)
- [7. Тексты и подстановки параметров FTL](#7-тексты-и-подстановки-параметров-ftl)
  - [Пример FTL для слотов `owner` и `targetHead`](#пример-ftl-если-в-сценарии-2-слота-owner-и-targethead)
  - [Параметры подстановки данных участника](#параметры-подстановки-данных-участника)
- [8. Значения словарей](#8-значения-словарей)
  - [8.1 Расы `SpeciesField`](#81-расы-speciesfield)
  - [8.2 Пол `SexField`](#82-пол-sexfield)
  - [8.3 Должность `JobField`](#83-должность-jobfield)
  - [8.4 Отдел `DepartmentField`](#84-отдел-departmentfield)
  - [8.5 Компонент / черта `ComponentField`](#85-компонент--черта-componentfield)
  - [8.6 Роль антагониста `AntagRoleField`](#86-роль-антагониста-antagrolefield)
  - [8.7 Типы целей антагониста `AntagObjectiveField`](#87-типы-целей-антагониста-antagobjectivefield)
  - [8.8 Режим раунда `Gamemode`](#88-режим-раунда-gamemode)

## 1. Структура файла

YAML-файл содержит список сценариев. В одном файле может быть несколько сценариев одной категории или разных категорий. Каждый элемент начинается с `- type: intentionScenario`. Вложенные объекты намерений и предикатов используют YAML-теги `!type:…`.

В следующем примере владелец получает намерение о долге капитана. У сценария один участник и один вариант намерения. Условие подбора исключает самого капитана.

```yaml
- type: intentionScenario
  id: CaptainOwesMeMoney
  category: Aggressive
  members:
    owner:
      intentions:
        - !type:Intention
          name: intentions-captain-owes-me-money-name
          description: intentions-captain-owes-me-money-description
          author: intentions-author-flaska-and-community
          infoOOC: intentions-captain-owes-me-money-ooc-info
          infoMaterials: intentions-captain-owes-me-money-copy
      entries:
        - !type:JobField
          operator: NotContains
          key: [Captain]
```


## 2. Поля сценария, участника и намерения

| Уровень | Поле | Правило для автора |
|---|---|---|
| Сценарий | `type`, `id` | Тип — `intentionScenario`. Идентификатор сценария `id` должен быть уникален во всём загружаемом наборе, в том числе между файлами. |
| Сценарий | `category` | Одна из трёх текущих категорий: `Friendly`, `Neutral`, `Aggressive`.|
| Сценарий | `weight` | Числовой относительный вес <u>при выборе сценария в категории</u>. Поле можно опустить, по умолчанию — 10.|
| Сценарий | `globalEntries` | Необязательный список общих условий раунда (**§ 6**). Для выдачи сценария должны выполняться все условия списка. |
| Сценарий | `members` | Словарь участников (**слотов**). Ключ — уникальное в этом сценарии **имя слота**. <br>Ровно один слот обязательно называется `owner`. <br>Для остальных автор выбирает имена, например `participant`, `targetHead`, `comrade` и т.п. |
| Участник | `intentions` | Непустой список вариантов намерений  `!type:Intention`. При выдаче участнику выбирается один вариант, учитывая относительный вес намерения `weight`. <br>*В одном сценарии персонаж может занимать только один слот!* |
| Участник | `entries` | Необязательный список условий подбора кандидата на этот слот (**§ 4**). Если `entries` не указан, у слота нет прямых условий подбора.<br> *Пример: для слота `owner` можно задать условие, что его кандидат не должен быть капитаном.*|
| Участник | `required` | Определяет, обязателен ли кандидат для этого слота. При `required: false` сценарий может состояться без этого участника, если подходящий кандидат не найден. <br> Для `owner` значение по умолчанию — `true` (**§ 3.2**). |
| Участник | `skipChance` | Вероятность пропуска необязательного второстепенного слота (`required: false`) даже при наличии подходящего кандидата. Задаётся числом от `0` до `1` (**§ 3.2**). <br> *Например, `skipChance: 0.1` означает, что слот пропускается в 10% случаев*. |
| Участник | `preEntries` | Необязательный словарь <u>**межслотовых условий**</u> (**§ 5**). Ключ словаря — имя другого слота из тех же `members`. <br> *Пример: для слота `targetHead` нужно подобрать главу того отдела, в котором работает `owner`.* |
| Намерение | `name`, `description` | Обязательные FTL-ключи намерения: название и описание. |
| Намерение | `author`, `infoOOC`, `infoMaterials` | Необязательные FTL-ключи намерения: автор, OOC-информация и материалы для копирования. |
| Намерение | `primary` | <span style="color: red;">Может вообще этот тег убрать и привязаться к owner'у: owner -> true, остальные -> false?</span><br>Указывает, является ли намерение основным. Для владельца сценария (`owner`) значение по умолчанию — `true`, поэтому поле можно опустить. Для намерений остальных участников указывают `primary: false`. |
| Намерение | `weight` | Относительный вес варианта <u>среди намерений этого же слота</u> (**§ 3**). Поле можно опустить или задать явно. <br> По умолчанию равен `10`. |
| Намерение | `hiddenTime` | Время, в течение которого намерение остаётся скрытым после выдачи участнику, например `20m`. Если поле не указано, намерение отображается сразу.|

### Ссылки на слоты и ключи FTL
Имя слота служит адресом для `preEntries` (**§ 5**) и текстовых подстановок (**§ 7**). Таким образом, например, при переименовании слота `targetHead` нужно обновить обе группы ссылок.

Разные слоты и сценарии могут ссылаться на один и тот же текст в FTL. Например, если у двух намерений один автор, в поле `author` можно указать один и тот же FTL-ключ. У каждого сценария при этом свой `id`.

## 3. Веса, обязательность и пропуск
### 3.1 Веса сценария и намерения (`weight`)
Веса применяются в два этапа:
1. Сначала система выбирает один из подходящих сценариев в категории с учётом весов сценариев.
2. Затем для каждого назначаемого участника система выбирает одно из намерений его слота с учётом весов этих намерений.

>Например, вес сценария равен `8`, а веса вариантов намерений владельца — `3` и `2`. Это означает, что после выбора этого сценария вероятность выдачи первого варианта намерения составляет **3/(3+2)** (60%), а второго — **2/(3+2)** (40%). <br>
*Т.е. вероятность выбора самого сценария определяется отношением его веса к сумме весов всех доступных сценариев. Аналогично для намерений*.

---
Пример двух вариантов намерений для слота `owner` (см. `- !type:Intention`):

```yaml
- type: intentionScenario
  id: CaptainDebtAlternatives
  category: Aggressive
  weight: 8
  members:
    owner:
      intentions:
        - !type:Intention
          name: intentions-captain-owes-me-money-name
          description: intentions-captain-owes-me-money-description
          author: intentions-author-flaska-and-community
          weight: 3
        - !type:Intention
          name: intentions-write-to-captain-name
          description: intentions-write-to-captain-description
          author: intentions-author-flaska-and-community
          weight: 2
      entries:
        - !type:JobField
          operator: NotContains
          key: [Captain]
```

### 3.2 Обязательность `required` и пропуск участника `skipChance`

| Поле | Правило |
|---|---|
| `required` внутри отдельного условия |  Относится к конкретному условию. Если у условия указано `required: false` и ни один кандидат ему не соответствует, это условие можно пропустить и продолжить подбор кандидата на слот по остальным условиям. Если поле не указано, условие считается обязательным (`required: true`).|
| `required` на уровне участника (слота) | Поле `required` указывается на уровне слота, рядом с `intentions` и `entries`. <br>При `required: false` сценарий может состояться без этого участника, если подходящий кандидат не найден. <br>Для слота `owner` по умолчанию действует `required: true`, поэтому поле можно опустить. |
| `skipChance` на уровне участника | Вероятность случайного пропуска <u>необязательного второстепенного слота</u> даже при наличии подходящего кандидата (от `0` до `1`). При пропуске участник не назначается и ни одно из намерений слота не выдаётся. |

>Для необязательного второстепенного участника укажите `required: false` у слота и `primary: false` у каждого варианта намерения.

Фрагмент `members` сценария `DemandKvasBarrel`:

```yaml
<…>
target: # Необязательный второстепенный слот
  required: false
  skipChance: 0.1 # Пропустить участника в 10% случаев
  intentions:
    - !type:Intention
      name: intentions-demand-kvas-barrel-name
      description: intentions-demand-kvas-barrel-description
      author: intentions-author-flaska-and-community
      primary: false
  entries:
    - !type:DepartmentField
      operator: NotContains
      key: [Command]
```

В остальных 90% случаев слот можно заполнить, если найдётся подходящий кандидат. Тогда веса намерений определяют, какой вариант он получит. Для соучастника, который должен появляться в 10% случаев при наличии кандидата, укажите `skipChance: 0.9`.

<span style="color: red;">Определить, что с ссылками в preEntries в таком случае, когда скипаем намерения, а там была ссылка между слотами</span>

## 4. Прямые условия участника — `entries`

Каждый элемент `entries` проверяет одно свойство кандидата.
- Поле — через тип объекта,<br>
  - *например, `!type:DepartmentField` проверяет принадлежность к отделу, а `!type:JobField` — должность персонажа*;
- Операция — через `operator`;
- Аргумент — через `key`. <br>

>Условия в списке объединяются по **И**/**AND**

*Например, два условия со значениями «сотрудник командования» и «профессия отличается от главы персонала» ограничивают один и тот же слот:*
```yaml
entries:
  - !type:DepartmentField
    operator: Contains
    key: [Command]
  - !type:JobField
    operator: NotContains
    key: [HeadOfPersonnel]
```

| Тип поля | Что проверяется | Описание и операторы |
|---|---|---|
| `JobField` | Должность | `Contains`, `NotContains`, `Equals`, `NotEquals`. <br> В `key` указывается список ID должностей, например, `Captain`. |
| `DepartmentField` | Принадлежность к отделу | `Contains`, `NotContains`, `Equals`, `NotEquals`. <br> В `key` указывается список ID отделов, например, `Security`, `Command`.|
| `SpeciesField` | Вид персонажа | `Contains`, `NotContains`, `Equals`, `NotEquals`. <br> В `key` указывается список ID видов, например, `Dwarf` и `Human`. |
| `SexField` | Пол | `Equals`, `NotEquals`. <br> В `key` указывается одно значение, например, `Male` или `Female`. |
| `AgeField` | Возраст | `GreaterThan`, `GreaterThanOrEquals`, `LessThan`, `LessThanOrEquals`, `Equals`, `NotEquals`.  <br> В `key` указывается число, например, `28`. |
| `ComponentField` | Наличие компонента | `Equals`, `NotEquals`, `Contains`, `NotContains`. В `key` указывают список ID компонентов, например `[PermanentBlindness]`. |
| `AntagRoleField` | Роль антагониста | `Equals`, `NotEquals`, `Contains`, `NotContains`. В `key` указывают список ID ролей, например `[Traitor]`. |
| `AntagObjectiveField` | Цель антагониста | `Equals`, `NotEquals`, `Contains`, `NotContains`. В `key` указывают список ID целей, например `[CaptainIDStealObjective]`. |

### Операторы и примеры записи
<table>
<thead>
<tr><th>Оператор</th><th>Описание</th><th>Пример</th></tr>
</thead>
<tbody>
<tr><td><code>Equals</code></td><td>Равно (=)</td><td>

```yaml
- !type:SexField
  operator: Equals
  key: Female
```

</td></tr>
<tr><td><code>NotEquals</code></td><td>Не равно (≠)</td><td>

```yaml
- !type:SexField
  operator: NotEquals
  key: Male
```

</td></tr>
<tr><td><code>GreaterThan</code></td><td>Больше (&gt;)</td><td>

```yaml
- !type:AgeField
  operator: GreaterThan
  key: 55
```

</td></tr>
<tr><td><code>LessThan</code></td><td>Меньше (&lt;)</td><td>

```yaml
- !type:AgeField
  operator: LessThan
  key: 50
```

<tr><td><code>GreaterThanOrEquals</code></td><td>Больше или равно (≥)</td><td>

```yaml
- !type:AgeField
  operator: GreaterThanOrEquals
  key: 40
```

</td></tr>

</td></tr>
<tr><td><code>LessThanOrEquals</code></td><td>Меньше или равно (≤)</td><td>

```yaml
- !type:AgeField
  operator: LessThanOrEquals
  key: 45
```

</td></tr>
<tr><td><code>Contains</code></td><td>Содержит хотя бы одно из указанных значений</td><td>

```yaml
- !type:SpeciesField
  operator: Contains
  key:
    - Dwarf
    - Human
```

</td></tr>
<tr><td><code>NotContains</code></td><td>Не содержит ни одного из указанных значений</td><td>

```yaml
- !type:JobField
  operator: NotContains
  key:
    - Janitor
    - Mime
    - Clown
    - Librarian
```

</td></tr>
</tbody>
</table>

## 5. Межслотовые условия — `preEntries`

Общая форма — `members.<исходный слот>.preEntries.<проверяемый слот>`, затем список условий.
<br>Ключ в `preEntries` — это имя слота, к которому применяется дополнительное условие на основе данных участника из слота, где задан `preEntries`.

>Условия в списке объединяются по **И**/**AND**

<span style="color: red;">допустим ли явный key для preEntries всегда опускается?  Какие поля можно сравнивать, что происходит при цикле или пропуске связанного слота.</span>

*В примере ниже для `targetHead` подбирают кандидата, который одновременно:*
- *входит в командование*,
- *работает в том же отделе, что и `owner`*.

*В `preEntries` проверка `DepartmentField` берёт отдел из слота `owner`, поэтому `key` можно опустить. Принадлежность к командованию проверяется в `targetHead.entries`.*

```yaml
- type: intentionScenario
  id: ReplaceIncompetentHead
  category: Aggressive
  members:
    owner:
      intentions:
        - !type:Intention
          name: intentions-replace-incompetent-head-name
          description: intentions-replace-incompetent-head-description
          author: intentions-author-flaska-and-community
      entries:
        # owner не должен входить в командование.
        - !type:DepartmentField
          operator: NotContains
          key: [Command]
      preEntries:
        # Кандидат на слот targetHead должен состоять в отделе owner.
        targetHead:
          - !type:DepartmentField
            operator: Contains
    targetHead:
      intentions:
        - !type:Intention
          name: intentions-challenged-by-subordinate-name
          description: intentions-challenged-by-subordinate-description
          author: intentions-author-flaska-and-community
          primary: false
          hiddenTime: 40m
      entries:
        # Помимо условия в preEntries, кандидат должен входить в командование.
        - !type:DepartmentField
          operator: Contains
          key: [Command]
```

Путь `owner.preEntries.targetHead` задаёт направление сравнения. Порядок записи слотов в YAML не задаёт порядок подбора.

## 6. Общие условия раунда — `globalEntries`

Общие условия раунда (глобальные предикаты) определяют, при каких условиях можно выдать сценарий. Их перечисляют в `globalEntries` на одном уровне с `members`. В каждом предикате указывают тип проверки, оператор сравнения `operator` и аргумент `key`.

>Все условия списка должны выполняться одновременно (**И / AND**).

---
<table>
<thead>
<tr><th>Тип проверки</th><th>Описание</th><th>Формат <code>key</code></th><th>Операторы</th><th>Пример YAML</th></tr>
</thead>
<tbody>
<tr>
<td><code>!type:Gamemode</code></td>
<td>Проверяет текущий режим раунда по его ID. </td>
<td>Строка (<code>String</code>) с ID из <code>GamePresetPrototype</code> с учётом регистра (<b>§ 8.8</b>).</td>
<td><code>Equals</code><br><code>NotEquals</code>
<span style="color: red;"><br>Contains, NotContains?</span>
</td>
<td>

```yaml
- !type:Gamemode
  operator: Equals
  key: Traitor
```

</td>
</tr>
<tr>
<td><code>!type:CrewCount</code></td>
<td>Считает всех активных членов экипажа независимо от должности. <i>Например, требуется не менее 30 человек.</i></td>
<td>Целое число (<code>Int</code>).</td>
<td><code>Equals</code><br><code>NotEquals</code><br><code>GreaterThan</code><br><code>GreaterThanOrEquals</code><br><code>LessThan</code><br><code>LessThanOrEquals</code></td>
<td>

```yaml
- !type:CrewCount
  operator: GreaterThanOrEquals
  key: 30
```

</td>
</tr>
<tr>
<td><code>!type:Crew</code></td>
<td>Проверяет число активных сотрудников на указанных должностях. <i>Например, нужно как минимум два офицера СБ.</i></td>
<td>Словарь (<code>Dictionary&lt;String, Int&gt;</code>). Ключ — ID должности в формате <code>Job&lt;НазваниеДолжности&gt;</code> (<b>§ 8.3</b>). Значение — числовой порог (<code>Int</code>).</td>
<td><code>Equals</code><br><code>NotEquals</code><br><code>GreaterThan</code><br><code>GreaterThanOrEquals</code><br><code>LessThan</code><br><code>LessThanOrEquals</code></td>
<td>

```yaml
- !type:Crew
  operator: GreaterThanOrEquals
  key:
    JobSecurityOfficer: 2
```

</td>
</tr>
<tr>
<td><code>!type:AntagCount</code></td>
<td>Считает активных игроков, у которых есть хотя бы одна роль антагониста. Учитываются роли режима раунда и гост-роли. <span style="color: red;">Каждый игрок учитывается один раз.</span></td>
<td>Целое число (<code>Int</code>).</td>
<td><code>Equals</code><br><code>NotEquals</code><br><code>GreaterThan</code><br><code>GreaterThanOrEquals</code><br><code>LessThan</code><br><code>LessThanOrEquals</code></td>
<td>

```yaml
- !type:AntagCount
  operator: GreaterThanOrEquals
  key: 3
```

</td>
</tr>
<tr>
<td><code>!type:ExlusiveAntagCount</code></td>
<td><span style="color: red;">Учитывает только влиятельных антагонистов: роль имеет признак <code>exclusiveAntag: true</code> в <code>MindRole</code>. <i>Например, предатель, глава революции, ядерный оперативник и т.п.</i>.</span></td>
<td>Целое число (<code>Int</code>).</td>
<td><code>Equals</code><br><code>NotEquals</code><br><code>GreaterThan</code><br><code>GreaterThanOrEquals</code><br><code>LessThan</code><br><code>LessThanOrEquals</code></td>
<td>

```yaml
- !type:ExlusiveAntagCount
  operator: GreaterThanOrEquals
  key: 1
```

</td>
</tr>
<tr>
<td><code>!type:StationTime</code></td>
<td>Сравнивает время с начала раунда с заданной длительностью. <i>Наример, должно пройти больше 20 минут с начала смены</i>.</td>
<td><td><span style="color: red;">Длительность, например <code>20m</code> (20 минут).</span></td>
<td><code>Equals</code><br><code>NotEquals</code><br><code>GreaterThan</code><br><code>GreaterThanOrEquals</code><br><code>LessThan</code><br><code>LessThanOrEquals</code></td>
<td>

```yaml
- !type:StationTime
  operator: GreaterThan
  key: 20m
```

</td>
</tr>
</tbody>
</table>

### Пример сценария

Сценарий `CampaignForSubstanceLegalization` доступен, когда на станции больше двух активных кадетов СБ и с начала смены прошло больше 20 минут.

```yaml
- type: intentionScenario
  id: CampaignForSubstanceLegalization
  category: Neutral
  globalEntries:
    - !type:Crew
      operator: GreaterThan
      key:
        JobSecurityCadet: 2
    - !type:StationTime
      operator: GreaterThan
      key: 20m
  members:
    owner:
      intentions:
        - !type:Intention
          name: intentions-campaign-for-substance-legalization-name
          description: intentions-campaign-for-substance-legalization-description
          author: intentions-author-flaska-and-community
```

Для первого условия нужны как минимум три кадета. Второе условие выполняется после `20m`.

## 7. Тексты и подстановки параметров FTL

В YAML указываются ключи локализации, а соответствующие им тексты хранятся в FTL-файлах. Это относится к полям `name`, `description`, `author`, `infoOOC` и `infoMaterials`.

Для подстановки сведений об участнике (слоте) система использует выражение непосредственно в FTL.

*Например, запись `{ имяСлота-name }` для подстановки имени и `{ имяСлота-department }` для подстановки отдела*.

### Пример FTL, если в сценарии 2 слота: `owner` и `targetHead`:
```ftl
intentions-replace-incompetent-head-description = Ваш глава — { targetHead-name }. Вы считаете, что можете лучше руководить отделом { owner-department }.
```

### Параметры подстановки данных участника

Вместо `имяСлота` укажите имя слота из `members`, например, `owner` или `targetHead`.

| Данные участника | Формат подстановки |
|---|---|
| Имя персонажа | `{ имяСлота-name }` |
| Отдел | `{ имяСлота-department }` |
| Пол | `{ имяСлота-sex }` |
| Вид (раса) | `{ имяСлота-species }` |
| Возраст | `{ имяСлота-age }` |
| Должность | `{ имяСлота-job }` |

Если значение параметра пустое, отображается <span style="color: red;">что отображается при null??????</span>.


## 8. Значения словарей

### 8.1 Расы `SpeciesField`

<span style="color: red;">Оставить только раундстарт расы (с губов)?</span>

| ID | Наименование |
|---|---|
| Abductor | **Серый, Абдуктор???** |
| Arachnid | Арахнид |
| BananaMen | Бананамен |
| Chitinid | Хитинид |
| Cyborg | **Киборг** |
| Diona | Диона |
| Dwarf | Дворф |
| Felinid | Фелинид |
| Feroxi | Ферокси |
| Gingerbread | Пряник |
| Harpy | Гарпия |
| Human | Человек |
| Hydrakin | Гидракин |
| IPC | КПБ |
| Kobold | Кобольд |
| Monkey | Обезьяна |
| Moth | Ниан |
| Oni | Они |
| Plasmaman | Плазмалюд |
| Reptilian | Унатх |
| Resomi | Резоми |
| Rodentia | Родентия |
| Scurret | Скюррет |
| Shadow | **Тень, Серый???** |
| Shadowkin | Тенекин |
| Shadowling | Тенеморф |
| Skeleton | Скелет |
| SlimePerson | Слаймолюд |
| Synth | **Синтетик???** |
| Tajaran | Таяран |
| Vox | Вокс |
| Vulpkanin | Вульпканин |
| Yowie | Йови |

### 8.2 Пол `SexField`
| ID | Наименование |
|---|---|
| Female | Женский |
| Male | Мужской |
| Unsexed | Бесполый |

### 8.3 Должность `JobField`

<span style="color: red;">Оставить только раунд старт роли (с губов)? Роли через пробел слепить вместе? Например, Head of Personnel → HeadOfPersonnel</span>

| ID | Наименование |
|---|---|
| Assistant | **Пассажир** |
| AtmosphericTechnician | Атмосферный техник |
| Bartender | Бармен |
| BlueshieldOfficer | Офицер «Синий Щит» |
| Botanist | Ботаник |
| Boxer | Боксёр |
| Brigmedic | Бригмедик |
| Captain | Капитан |
| CargoTechnician | Грузчик |
| CentCommOfficial | Представитель ЦК |
| CentcommQuarantineOfficer | Агент карантинной службы ЦК |
| CentralCommandAuditor | Инспектор ЦК |
| Chaplain | Священник |
| Chef | Шеф-повар |
| Chemist | Химик |
| ChiefEngineer | Старший инженер |
| ChiefMedical Officer | Главный врач |
| Clown | Клоун |
| CommandMaid | Горничная командования |
| Conquest | Конквест |
| Cyborg | Борг |
| DeathsquadOperative | Агент ЦК |
| Detective | Детектив |
| Diplomat | Дипломат NanoTrasen |
| ERTChaplain | Священник ОБР |
| ERTEngineer | Инженер ОБР |
| ERTJanitor | Уборщик ОБР |
| ERTLeader | Лидер ОБР |
| ERTMedic | Медик ОБР |
| ERTSecurity | Офицер безопасности ОБР |
| HeadofPersonnel | **Глава персонала** |
| HeadofSecurity | Глава службы безопасности |
| HECUOperative | Агент HECU |
| HighCommander | Офицер Синдиката |
| Janitor | Уборщик |
| Lawyer | Адвокат |
| Librarian | Библиотекарь |
| Magistrate | Магистрат |
| MedicalDoctor | Врач |
| MedicalIntern | Интерн |
| MercenaryCaptain | Капитан Наёмников |
| Mime | Мим |
| Musician | Музыкант |
| NanotrasenCareerTrainer | Наставник ЦК |
| NanotrasenRepresentative | Представитель NanoTrasen |
| NavyCaptain | Капитан ВКФ |
| NavyOfficer | Офицер ЦК |
| OuterCommander | Офицер ТСФ |
| Overall | Общее |
| Paramedic | Парамедик |
| PartyMaker | Патимейкер |
| Passenger | Пассажир |
| Pilot | Пилот |
| Psychologist | Психолог |
| Quartermaster | Квартирмейстер |
| RadioHost | Радиоведущий |
| Reporter | Репортёр |
| ResearchAssistant | Научный ассистент |
| ResearchDirector | Научный руководитель |
| Roboticist | Робототехник |
| SalvageSpecialist | Утилизатор |
| Scientist | Учёный |
| SecurityCadet | Кадет СБ |
| SecurityClown | Клоун СБ |
| SecurityOfficer | Офицер СБ |
| ServiceWorker | Сервисный работник |
| ShaftMiner | Шахтёр |
| SpecialOperationsOfficer | Офицер спецопераций |
| StationAI | Станционный ИИ |
| StationEngineer | Инженер |
| Surgeon | Хирург |
| TechnicalAssistant | Технический ассистент |
| TheG-Man | G-Man |
| UndercoverNavyOfficer | Офицер под прикрытием |
| Virologist | Вирусолог |
| Visitor | Посетитель |
| Warden | Смотритель |
| WardenHelper | Помощник смотрителя |
| Zookeeper | Зоотехник |

### 8.4 Отдел `DepartmentField`

<span style="color: red;">Силиконы, Особый и Центральное командование убрать???</span>

| ID | Наименование |
|---|---|
| Cargo | Снабжение |
| Central Command | Центральное командование |
| Civilian | Сервисный |
| Command | Командование |
| Engineering | Инженерный |
| Legal | Юридический |
| Medical | Медицинский |
| Science | Научный |
| Security | Служба безопасности |
| Silicon | Силиконы |
| Specific | Особый |


### 8.5 Компонент / черта `ComponentField`

<span style="color: red;">Имплант щит разума же тут? Какие еще будут черты, с губов взять? Языки сюда включать?</span>

| ID | Наименование |
|---|---|
| ID компонента | Наименование в игре |
|---|---|
| `MindShield` | Имплант защиты разума |
| `Accentless` | Отсутствие акцента |
| `PermanentBlindness` | Слепота |
| `FrenchAccent` | Французский акцент |
| `FrontalLisp` | Сигматизм |
| `GermanAccent` | Немецкий акцент |
| `ImpairedMobility` | Нарушение подвижности |
| `ReplacementAccent` | Патологический лжец |
| `LightweightDrunk` | Быстрое опьянение |
| `BlackAndWhiteOverlay` | Монохромазия |
| `Muted` | Немота |
| `Narcolepsy` | Нарколепсия |
| `Pacified` | Пацифист |
| `Paracusia` | Паракузия |
| `PermanentBlindness` | Близорукость |
| `ReplacementAccent` | Шотландский акцент |
| `Snoring` | Храп |
| `StutteringAccent` | Заикание |
| `SocialAnxiety` | Социофобия |
| `SouthernAccent` | Диалект юга США |
| `SpanishAccent` | Испанский акцент |
| `Unrevivable` | Невозрождаемость |
| `ReplacementAccent` | Деменция |
| `ReplacementAccent` | Акцент Богана |
| `MedievalAccent` | Средневековый акцент |
| `ReplacementAccent` | Хитрый говор |
| `ReplacementAccent` | Британский акцент |
| `LegsParalyzed` | Прикован к инвалидному креслу |
| `MovementImpaired` | Нарушение походки |
| `Deaf` | Глухой |
| `PirateAccent` | Пиратский акцент |
| `ReplacementAccent` | Ковбойский акцент |
| `ReplacementAccent` | Итальянский акцент |
| `UltraVision` | Ультрафиолетовое зрение |
| `DogVision` | Дейтеранопия |

### 8.6 Роль антагониста `AntagRoleField`

<span style="color: red;">Тут оставить только раундстартовых антагов из таблицы лобби?
А нюки и блоб, может только таких, типа агенты, революционеры, нулевые? Что с мидраундовыми - исключаем?</span>

| ID | Наименование |
|---|---|
| TempGeminiGhostRoleAntag | **—** |
| Xenomorph | **Ксеноморф** |
| GangLeader | **Лидер банды** |
| Heretic | Еретик |
| GenericTeamAntagonist | **Командный антагонист** |
| BorgGhostAntagonistGoob | **—** |
| Slasher | **Маньяк** |
| GenericFreeAgent | Свободный агент |
| AbductorAgentAntag | **Агент-абдуктор** |
| GenericGhostAntagonistGoob | **—** |
| CosmicAntagCultist | Космический культист |
| AbductorVictimAntag | Похищенный абдукторами |
| EngineeringFreeAgentGoob | **—** |
| Pirate | Космический пират |
| XenomorphsInfestationRoundstart | **—** |
| Shadowling | **Тенеморф** |
| Ghoul | **Гуль** |
| Contractor | Наёмник Синдиката |
| Blob | **Блоб** |
| SlaughterDemon | **Демон резни** |
| PassengerGhostAntagonistGoob | **—** |
| GenericFreeAgentGoob | **—** |
| Mindcontrolled | **Подчинённый** |
| CosmicAntagColossus | **Космический колосс** |
| AbductorScientistAntag | **Учёный-абдуктор** |
| SecurityFreeAgentGoob | **—** |
| Thrall | **Тралл** |
| GangMember | Член банды |
| GenericAntagonist | **Соло-антагонист** |
| LoneAbductorAntag | **Одинокий абдуктор** |
| MimeGhostAntagonistGoob | **Ассамим** |
| ClownGhostAntagonistGoob | **Гоблин-клоун** |
| Apprentice | **Подмастерье** |
| Devil | Дьявол |
| CorporateAgent | Корпоративный агент |
| HeadRev | Глава революции |
| Nukeops | **Ядерный оперативник** |
| NukeopsCommander | **Командир ядерных оперативников** |
| NukeopsMedic | **Медик ядерных оперативников** |
| ParadoxClone | Парадоксальный клон |
| Rev | Революционер |
| GenericSiliconAntagonist | **Синтетик антагонист** |
| Dragon | **Космический дракон** |
| SpaceNinja | Космический ниндзя |
| SubvertedSilicon | **Взломанный борг** |
| Survivor | Выживший |
| Thief | Вор |
| Traitor | Агент Синдиката |
| TraitorSleeper | Спящий агент Синдиката |
| Wizard | Маг |
| Xenoborg | **Ксеноборг** |
| Zombie | **Зомби** |
| Changeling | Генокрад |
| InitialInfected | Нулевой заражённый |
| MothershipCore | **Ядро ксеноборгов** |


### 8.7 Типы целей антагониста `AntagObjectiveField`

<span style="color: red;">Какие значения тут? Сейчас тут id общие, но не уверен что они сработают</span>

| ID | Наименование |
|---|---|
| AltarNanotrasenStealObjective | Кража: алтарь Нанотрейзен |
| AmePartFlatpackStealObjective | Кража: упаковка ДАМ |
| BaseCaptainObjective | Базовая цель: капитан |
| BaseChangelingObjective | Базовая цель: генокрад |
| BaseCMOStealObjective | Базовая цель: главврач кража |
| BaseCodeObjective | Базовая цель: коды |
| BaseDragonObjective | Базовая цель: дракон |
| BaseFreeObjective | Базовая цель: свободная |
| BaseHelpProgressObjective | Базовая цель: помощь прогресс |
| BaseKeepAliveObjective | Базовая цель: выжить |
| BaseKillObjective | Базовая цель: устранение |
| BaseLivingObjective | Базовая цель: выживание |
| BaseNinjaObjective | Базовая цель: ниндзя |
| BaseObjective | Базовая цель |
| BaseParadoxCloneObjective | Базовая цель: парадокс клон |
| BaseRDStealObjective | Базовая цель: НИО кража |
| BaseSocialObjective | Базовая цель: социальная |
| BaseStealObjective | Базовая цель: кража |
| BaseSurviveObjective | Базовая цель: выживание |
| BaseTargetObjective | Базовая цель: цель |
| BaseThiefObjective | Базовая цель: вор |
| BaseThiefStealAnimalObjective | Базовая цель: вор кража животное |
| BaseThiefStealCollectionObjective | Базовая цель: вор кража коллекция |
| BaseThiefStealObjective | Базовая цель: вор кража |
| BaseThiefStealStructureObjective | Базовая цель: вор кража структура |
| BaseTraitorObjective | Базовая цель: предатель |
| BaseTraitorSocialObjective | Базовая цель: предатель социальная |
| BaseTraitorStealObjective | Базовая цель: предатель кража |
| BaseWizardObjective | Базовая цель: волшебник |
| BingusStealObjective | Кража: кошка |
| BoozeDispenserStealObjective | Кража: раздатчик алкоголя |
| CaptainGunStealObjective | Кража: капитан лазерный пистолет |
| CaptainIDStealObjective | Кража: капитана ID-карта |
| CaptainJetpackStealObjective | Кража: капитан джетпак |
| CaptainSwordStealObjective | Кража: капитан меч-сабля |
| CargoShuttleCircuitboardStealObjective | Кража: консоль управления грузовым шаттлом (консольная плата) |
| CarpRiftsObjective | Открыть разломы карпов |
| ChangelingSurviveObjective | Выживание: генокрад |
| ChemDispenserStealObjective | Кража: раздатчик химикатов |
| ChiefEngineerToolbeltStealObjective | Кража: шеф инженер пояс для инструментов |
| ClipboardStealObjective | Кража: планшет |
| ClothingEyesHudsStealCollectionObjective | Кража коллекции: одежда очки HUD |
| ClothingHeadHatWardenStealObjective | Кража: фуражка смотрителя |
| ClothingHeadsetAltMedicalStealObjective | Кража: гарнитура ГВ |
| ClothingNeckClownmedalStealObjective | Кража: медаль клоуна |
| CMOCrewMonitorStealObjective | Кража: главврач экипаж монитор |
| CMOHyposprayStealObjective | Кража: главврач гипоспрей |
| CorgiMeatStealObjective | Кража: корги мясо |
| DieObjective | Погибнуть |
| DoorjackObjective | Взлом дверей |
| DoorRemoteStealCollectionObjective | Кража коллекции: пульты от шлюзов отделов |
| DragonSurviveObjective | Выживание: дракон |
| EnergyMagnumStealObjective | Кража: энергетический магнум |
| EscapeShuttleObjective | Побег на шаттле |
| EscapeThiefShuttleObjective | Побег вора на шаттле |
| FaxMachineCaptainStealObjective | Кража: факс дальнего действия капитана |
| FlippoEngravedLighterStealObjective | Кража: гравированная зажигалка флиппо |
| FreezerHeaterStealObjective | Кража: охладитель/нагреватель |
| HandTeleporterStealObjective | Кража: ручной телепортер |
| HeadBedsheetStealCollectionObjective | Кража коллекции: одеяла глав |
| HeadCloakStealCollectionObjective | Кража коллекции: плащи глав |
| HijackTradeStationObjective | Угон торговой станции |
| IanStealObjective | Кража: Иан |
| IDCardsStealCollectionObjective | Кража коллекции: ID карты |
| KillRandomHeadObjective | Устранить случайного главу |
| KillRandomPersonObjective | Устранить случайного персонажа |
| KillStationAiObjective | Устранить ИИ станции |
| KnuckleDustersStealObjective | Кража: кастет Dusters |
| LAMPStealCollectionObjective | Кража коллекции: светильники |
| MagbootsStealObjective | Кража: магнитные ботинки |
| MailStealCollectionObjective | Кража коллекции: почта |
| MassArrestObjective | Массовые аресты |
| McGriffStealObjective | Кража: МакГрифф |
| MedicalTechFabCircuitboardStealObjective | Кража: медицинский ТехФаб (машинная плата) |
| MortyStealObjective | Кража: поссум Морти |
| NinjaSurviveObjective | Выживание: ниндзя |
| NuclearBombStealObjective | Кража: ядерная боеголовка |
| NukeDiskStealObjective | Кража: диск ядерной аутентификации |
| OfficerHandgunsStealCollectionObjective | Кража коллекции: офицер пистолеты |
| ParadoxCloneKillObjective | Устранение парадоксального клона |
| ParadoxCloneLivingObjective | Выживание парадоксального клона |
| PlantRDStealObjective | Кража: комнатное растение научрука |
| RandomTraitorAliveObjective | Сохранить предателя в живых |
| RandomTraitorProgressObjective | Помочь прогрессу предателя |
| RDHardsuitStealObjective | Кража: НИО скафандр научрука |
| RenaultStealObjective | Кража: Алиса |
| ShivaStealObjective | Кража: Шива |
| SpiderChargeObjective | Подрыв паучьего заряда |
| StampStealCollectionObjective | Кража коллекции: печати глав |
| StealResearchObjective | Кража исследований |
| SupercritAnomaliesObjective | Вывести аномалии в сверхкрит |
| TechnologyDiskStealCollectionObjective | Кража коллекции: технологические диски |
| TegStealObjective | Кража: термоэлектрический генератор |
| TerrorObjective | Террор |
| ToiletGoldenStealObjective | Кража: золотой унитаз |
| TropicoStealObjective | Кража: Тропико |
| WalterStealObjective | Кража: Уолтер |
| WantedListCartridgeStealObjective | Кража: разыскиваемых список картридж |
| WizardDemonstrateObjective | Продемонстрировать силу волшебника |
| WizardSurviveObjective | Выжить волшебником |
| XenoArtifactStealObjective | Кража: ксено артефакт |

### 8.8 Режим раунда `Gamemode`

В `key` подставляют ID из первого столбца.

| ID режима (`GamePresetPrototype`) | Наименование |
|---|---|
| `AllAtOnce` | Всё и сразу |
| `AllerAtOnce` | Ещё больше и сразу |
| `Blob` | Блоб |
| `Changeling` | Генокрады |
| `CosmicCult` | Космокульт |
| `Deathmatch` | Смертельная битва |
| `Dynamic` | Динамичный |
| `Extended` | Расширенный |
| `Greenshift` | Гриншифт |
| `Honkops` | ХОНК Оперативники |
| `KesslerSyndrome` | Синдром Кесслера |
| `NukeLing` | Ядерные Оперативники |
| `Nukeops` | Ядерные Оперативники |
| `NukeTraitor` | Ядерные Оперативники и предатели |
| `OopsAllThieves` | Упс, все воры! |
| `RevLing` | Революционеры-генокрады |
| `Revolutionary` | Революционеры |
| `RevTraitor` | Революционеры-предатели |
| `Sandbox` | Песочница |
| `Secret` | Секрет |
| `SecretCosmicCult` | Секрет Космокульт |
| `SecretPlusAdmeme` | Секрет+ Хаос |
| `SecretPlusLow` | Секрет+ Лёгкий |
| `SecretPlusLowpop` | Секрет+ для малого онлайна|
| `SecretPlusMid` | Секрет+ Средний |
| `Shadowling` | Тенеморфы |
| `Survival` | Выживание |
| `SurvivalPlusMid` | Выживание+ |
| `TheGhost` | Призрак |
| `TheGuide` | Путеводитель |
| `Traitor` | Предатели |
| `Traitorling` | Генокрады и предатели |
| `Wizard` | Маг |
| `Xenoborgs` | Ксеноборги |
| `Xenomorphs` | Ксеноморфы |
| `Zombie` | Зомби |
| `Zombieteors` | Зомбитеоры |





# IntentionEditor 2.0

Откройте `index.html` в браузере. Готовая сборка работает локально без установки Node.js и без подключения к сети. Интернет нужен только для перевода названий через MyMemory. Для переноса достаточно `index.html`, `app.bundle.js`, `styles.css` и `IntentionEditor.ico` из одной сборки.

Редактор работает с одним сценарием в формате [intentionScenario](docs-source/intentions-yaml-spec.md). Старые комплекты `scenarioTemplate` и `intentionTemplate` не импортируются. Для текстов используется один язык. Кнопки RU и EN меняют интерфейс, подсказки и подписи справочников. Введённые тексты остаются на языке автора.

## Создание сценария

1. Укажите название, категорию и вес сценария. Стандартный вес 10. Условия раунда раскрываются под этими полями.
2. Заполните намерение обязательного владельца `owner`. Звёздочкой отмечены название и описание. Для немедленного показа оставьте время скрытия пустым. Для таймера подойдут `20m` или `1h30m`.
3. Кнопка **+** рядом с вкладками добавляет вариант тому же участнику. Кнопка **Добавить участника** создаёт новый слот со своими условиями. Имена второстепенных слотов можно менять. Используйте латинскую букву в начале, затем буквы, цифры, дефис или подчёркивание.
4. В поле **Описание** или **Материалы для копирования** поставьте курсор в нужное место, нажмите **{ … }**, выберите участника и свойство. Например, `{ targetHead-name }` подставит имя главы. Доступны имя, отдел, пол, раса, возраст и должность. Переименование слота обновит сравнения и подстановки.
5. Нажмите сообщение в разделе проверки, чтобы перейти к полю. Удаление запрашивает подтверждение. Отмена и повтор доступны кнопками вверху, Ctrl+Z и Ctrl+Y или Ctrl+Shift+Z.
6. Скопируйте или скачайте YAML и FTL внизу страницы. Сохраните оба файла перед переносом на другой компьютер.

Вкладка копирует автора, OOC-информацию и материалы из активного варианта. Если автор пуст, используется первое намерение владельца, затем первое заполненное имя автора в сценарии. Новый слот получает автора по тому же правилу начиная с владельца. Тексты копий независимы. Кнопка **Вставить стандартный текст** использует текущий язык интерфейса и запрашивает подтверждение замены непустого значения.

Черновик автоматически сохраняется в локальном хранилище браузера под ключом `intention-editor.draft.v3`. Предыдущий `intention-editor.draft.v2` не изменяется. История отмены действует до перезагрузки. Смена браузера, пути к локальному файлу или адреса сайта может привести к открытию другого хранилища.

## Ввод значений и исправление ошибок

Пример заполнения виден в пустом поле. Значок **?** рядом с подписью открывает пояснение.

| Поле | Формат |
|---|---|
| Численность экипажа, количество по должностям, число антагонистов, возраст | Целое число от 0 до 2 147 483 647. Ноль допустим. |
| Вес сценария | Число больше нуля, например `10` или `2,5`. |
| Вероятность выпадения | Если намерений несколько, укажите от 0,01 до 99,99%. Единственное намерение получает 100%. |
| Вероятность пропуска | От 0 до 100%. Пустое поле опускает `skipChance` при экспорте. |
| Время с начала раунда и время скрытия | Дни `d`, часы `h`, минуты `m`, секунды `s`, миллисекунды `ms`. Для показа сразу оставьте время скрытия пустым. |

Введите число без знака процента и без единицы возраста. В дробных значениях допустимы запятая и точка. Для длительности указывайте единицы прямо в поле. Например, `1h30m` и `1,5h` означают 1 час 30 минут. Расшифровка появится под полем.

Редактор блокирует недопустимые символы. Если вставка из буфера нарушает формат, она отклоняется целиком. Во время набора можно временно очистить поле или оставить незавершённое значение. После выхода из поля редактор подскажет, что исправить.

При импорте ошибочные числа, включая `.nan` и `.inf`, можно исправить в форме. Для ошибочного веса намерения введите вероятность на соответствующей вкладке. Если вариант один, введите `100`. Перейти к полю можно из списка ошибок. До исправления чисел или длительностей предпросмотр YAML приостанавливается, а предпросмотр FTL остаётся доступным. Ошибки структуры YAML нужно исправить в исходном файле.

Если OOC-информация точно совпадает со стандартным текстом, редактор экспортирует её один раз для всех участников сценария. Для русского текста используется ключ `intentions-<ScenarioId>-ooc-info-ru`, для английского – `intentions-<ScenarioId>-ooc-info-en`. Если ключ занят другим сообщением, редактор добавляет номер. Изменение стандартного текста в одной вкладке создаёт отдельное сообщение и сохраняет текст остальных вкладок.

## Как работают проценты

Вероятности на вкладках рассчитываются отдельно для каждого участника. Условия подбора общие для всех его намерений. Если намерение одно, оно получает 100%. Новому намерению достаётся 1/N, где N – число вкладок после добавления. При добавлении, удалении или ручном изменении вероятности остальные намерения сохраняют свои пропорции.

| Операция | Вкладки | Веса YAML |
|---|---|---|
| Два варианта | 60% / 40% | 3 / 2 |
| Добавление третьего | 40% / 26,67% / 33,33% | 6 / 4 / 5 |
| Удаление третьего | 60% / 40% | 3 / 2 |
| Три равных варианта | 33,34% / 33,33% / 33,33% | 1 / 1 / 1 |

Доли хранятся как отношения целых чисел. При показе до сотых доли процента редактор распределяет остаток округления по наибольшим дробным частям. При импорте сохраняются заданные веса до правки распределения. Если после множества ручных изменений сокращённые веса перестают помещаться в 32-битное целое со знаком, при экспорте используется приближение с суммой порядка миллиарда.

Параметр пропуска `skipChance` доступен для необязательных второстепенных участников. Значение 10% даёт `skipChance: 0.1`. При наличии подходящего кандидата вероятность участия составит 90%.

## Условия и сравнения

Прямые условия задают требования к кандидату. Обязательность участника и обязательность отдельного условия настраиваются отдельно. В списках можно искать по ID и обоим переводам. Ввод значения вне справочника вызывает предупреждение. При экспорте оно сохраняется с исходным регистром.

Сравнения редактируются у проверяемого участника. Например, в блоке `targetHead` можно выбрать «Возраст > owner». Редактор запишет следующее условие у источника данных внутри `members`.

```yaml
owner:
  preEntries:
    targetHead:
      - !type:AgeField
        operator: GreaterThan
```

При подборе сначала требуется владелец, затем глава. Редактор исключает замыкающие цикл варианты выбора и показывает путь цикла при импорте. Взаимные упоминания в текстах допустимы. Ссылки на пропускаемого участника отмечаются предупреждением. Вычисленный порядок показывает зависимости слотов, наличие подходящих игроков определяется в игре.

## Импорт и экспорт

Нажмите **Импортировать**, выберите файлы или вставьте их содержимое. После проверки выберите один сценарий из списка. Одинаковые ID можно различить по файлу и номеру строки. Для конфликта ID у открытого сценария доступно создание нового ID. Предлагаемые исправления формы `preEntries`, регистра оператора и `primary` показываются перед подтверждением. При отмене остаётся прежний черновик.

YAML можно открыть отдельно. Чтобы подключить переводы позже, снова откройте импорт, укажите только FTL и подтвердите замену совпавших текстов. До загрузки недостающих текстов доступен экспорт YAML. Разные определения одного ключа в загружаемом FTL требуется исправить в исходных данных.

- `intention_scenarios.<ScenarioId>.yml` содержит только открытый сценарий. Сохраните его отдельно от исходного сборника.
- `intentions.<ScenarioId>.ftl` содержит используемые сообщения по одному определению на ключ. Если один ключ импортирован несколько раз, изменение общего текста отражается на всех его использованиях в сценарии. Кнопка общего текста позволяет отделить копию с новым ключом.

Экспорт генерирует файлы заново. Исходное форматирование и произвольные комментарии могут измениться. Поддерживаются сообщения FTL с однострочными и многострочными значениями и подстановками персонажей по спецификации. Сложные выражения Fluent, старые переменные и YAML-алиасы не предназначены для этого редактора.

## Автоматические ID и FTL-ключи

Новые ID и ключи формируются локально без случайных символов. Название сценария «Долг капитана» даёт `DolgKapitana`, название намерения «Старый долг» даёт `staryy-dolg`. Английское название можно ввести в любое из этих полей независимо. Если вы меняете само название намерения, его увидят игроки. Название сценария остаётся в комментарии `# scenario-title: Долг капитана`. При импорте также распознаётся `# editor-title:`. Без комментария используется первое название владельца из FTL или ID сценария.

```ftl
# DolgKapitana / owner / 1
intentions-DolgKapitana-staryy-dolg-name = Старый долг
intentions-DolgKapitana-staryy-dolg-description = Вы уверены, что капитан вам задолжал.
```

В ключе `intentions-<ID сценария>-<название намерения>-ooc-info` каждая из двух частей может содержать до 100 символов. Дефис между ними и суффикс поля (`name`, `description`, `author`, `ooc-info`, `copy`) в лимиты не входят. Если название сценария начинается с цифры или не содержит букв и цифр, добавляется `Scenario`. Для пустой основы намерения используется `variant`. При совпадениях редактор подбирает свободный номер, например `DolgKapitana2` или `staryy-dolg-2`. Номер входит в лимит соответствующей части.

Под полями сразу видны ID и ключ названия. Копирование и скачивание их не фиксируют. Импортированные ID и ключи сохраняются, включая существующие случайные суффиксы. После импорта или успешного перевода нажмите **Изменить** у нужного названия и подтвердите пересчёт. Изменение названия сценария обновляет созданные редактором ключи. Ключи импортированных намерений сохраняются до явного изменения их названий или общего перевода.

### Перевод идентификаторов на английский

В русском интерфейсе заполните названия всех вкладок, затем рядом с заголовком **Экспорт** нажмите **Перевести идентификаторы** и подтвердите действие. Если импортирован только YAML, сначала подключите FTL с названиями. Редактор переводит ID и ключи, в том числе импортированные. Исходные тексты остаются на языке автора. Сохраните оба файла вместе и обновите внешние ссылки. Перевод можно отменить одним действием.

Редактор обращается к [MyMemory](https://mymemory.translated.net/doc/spec.php) из браузера. Из содержимого сценария отправляются только названия с русскими буквами, до 100 символов каждое. Контактный адрес `intentioneditor@gmail.com` виден в запросах и сборке сайта. Повторные запросы для одинаковых названий исключаются до перезагрузки страницы. Интервал между запусками перевода составляет 3 секунды, ожидание одного ответа ограничено 10 секундами. Если пользователь отменяет перевод, сервис недоступен или исчерпан лимит, ID и ключи остаются прежними.

Уникальность проверяется в пределах черновика и загруженных материалов. Ключи из неизвестных редактору файлов не проверяются. При объединении независимых наборов проверьте общую локализацию и ID сценариев.

## Стиль интерфейса

- Для персонажа используйте «участник» и «participant». Слово «слот» оставьте для имени слота и технических ссылок.
- Для выбора намерения используйте «вероятность выпадения» и «selection probability». Вес сценария указывается числом, вероятность – в процентах.
- Начинайте подписи кнопок с глагола. В подсказке объясняйте назначение поля и приводите короткий пример. В сообщении об ошибке подскажите, что исправить.
- В русских текстах используйте «ёлочки» и среднее тире. В заголовках, примерах внутри полей и коротких уведомлениях точка в конце не нужна.
- Обновляйте обе локализации вместе. Сохраняйте одинаковые подстановки в переводах и исходное написание технических ID.

## Настройка и сборка

В `js/data/catalog-data.js` добавьте запись в нужный массив справочника.

```js
{ id: "Captain", labels: { ru: "Капитан", en: "Captain" }, displayWeight: 100 }
```

Больший `displayWeight` поднимает значение выше в режиме «Сначала частые». При равном приоритете используется алфавит выбранного языка. Значение по умолчанию равно нулю. Режим «По алфавиту» игнорирует приоритет. Эти веса в игровой YAML не включаются.

Категории, свойства, допустимые операторы и типы значений описаны в `js/catalogs.js`. Указанное в спецификации написание `ExlusiveAntagCount` сохранено. Стандартный OOC-текст находится в `js/constants.js`, переводы интерфейса — в `js/data/ui-strings.js`.

Профили ввода определены в `js/input-rules.js`. В `js/catalogs.js` параметры `input` уточняют профиль отдельного условия. Например, `input: { example: 5, hint: "jobCountHint" }` задаёт пример и ключ локализованной подсказки. Для целых чисел можно переопределить `min` и `max` в пределах игрового типа. Форма, проверка и экспорт используют одни правила.

После правок исходников пересоберите `app.bundle.js`. Используйте Node.js 22 или новее. Из папки `IntentionEditor` выполните

```powershell
npm ci
npm test
npm run smoke
npm run build
```

В сборку входят YAML-парсер и модули приложения. GitHub Pages выполняет проверку и сборку перед публикацией. Если каталог примеров доступен, дымовая проверка дополнительно открывает все 53 записи и проверяет повторный экспорт. Изменения в примерах могут потребовать обновить ожидаемое количество записей и конфликтов в тесте.
