# Спецификация YAML-формата сценариев Intentions

Документ описывает структуру сценария, правила подбора участников и связь YAML с текстами локализации FTL.

### <span style="color: red;">**Вопросы:**</span>
- [x] Возможности выбора 1-ого и того же персонажа на несколько слотов в 1-ом сценарии отсутствует?
- [x] Как задавать глобальную проверку активных тегов событий и праздников?
- [ ] Как применяется оператор в предикате `Crew`, если в словаре указано несколько должностей?
- [ ] Как рассчитывается зависимости (очередность вычисления кандидатов на сценарий) между слотами?
  - чтобы не было узлов, которые не позволят определить кандидата (при неверно составленном сценарии
  - учитывая пропуск сценария `skipChance`
  - есть ли проверка в игре, или делать в редакторе?
- [o] Внизу проверить бы словарь key
- [o] В игре есть способ одинаковое содержимое объединить под один FTL ключ(например, чтобы не плодить ключи author)?
- [ ] Как выдаются намерения?
  - только раундстартовым членам экипажа и мидраундовым, входящим через лобби?
  - что происходит, если персонаж умер (просто мертв, но не покинул тело; покинул тело; афк и ливеры и т.п.)
  - возможность выдачи антагонистам или гост-ролям? Ограничимся только экипажем?
- [o] Contains, NotContains - это содержит хотя бы одно совпадение или все вместе?
- [o] Подтвердить доступные операторы к полям:

>**JobField**: `Contains, NotContains, Equals, NotEquals`<br>
**DepartmentField**: `Contains, NotContains, Equals, NotEquals`<br>
**SpeciesField**: `Contains, NotContains, Equals, NotEquals`<br>
**SexField**: `Equals, NotEquals`<br>
**AgeField**: `GreaterThan, GreaterThanOrEquals, LessThan, LessThanOrEquals, Equals, NotEquals`

- [ ] Уточнить формат генерируемых FTL ключей (привязаться к дате и времени создания? или названию?)
- [ ] При required: false сценарий может состояться без этого участника, если подходящий кандидат для слота не найден (указываем только у второстепенных намерений, нужно ли будет значение по умолчанию, если опустить, или всегда заполняем?).
- [ ] Уточнить, все ли поля доступны для межслотового сравнения (preEntries)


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
|hasMindshield| **Имплант защиты разума** |
| Accentless | Без акцента |
| Blindness | Слепота |
| French Accent | Французский акцент |
| Frontal Lisp | Шепелявость |
| German Accent | Немецкий акцент |
| Hemophilia | Гемофилия |
| Impaired Mobility | Ограниченная подвижность |
| Liar | Лжец |
| Lightweight Drunk | Легко пьянеет |
| Monochromacy | Монохромия |
| Muted | Немота |
| Narcolepsy | Нарколепсия |
| Pacifist | Пацифист |
| Pain Numbness | Нечувствительность к боли |
| Paracusia | Паракузия |
| Poor Vision | Плохое зрение |
| Scottish Accent | Шотландский акцент |
| Snoring | Храп |
| Social Anxiety | Социальная тревожность |
| Southern Accent | Южный акцент |
| Spanish Accent | Испанский акцент |
| Unrevivable | Неоживляемый |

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
