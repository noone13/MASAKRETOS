# PolSim Engine

Silnik do tworzenia gier ekonomiczno-strategicznych o rządzeniu państwem.

## Wersja

0.1.0 (Etap 1: Fundament)

## Opis

PolSim Engine to modularny silnik gier strategicznych, który umożliwia tworzenie symulacji politycznych i ekonomicznych. Silnik obsługuje:

- **Agentów** - postacie w grze z atrybutami (lojalność, kompetencje, ambicja, odwaga, podatność na korupcję)
- **System rozkazów** - wydawanie i rozstrzyganie poleceń z mechanizmami odmowy, sabotażu i zdrady
- **Wskaźniki** - dynamiczny system wskaźników z wzajemnymi zależnościami
- **Instytucje** - struktury hierarchiczne z pozycjami i uprawnieniami
- **Frakcje** - grupy interesów z własnymi celami i strategiami
- **Eventy** - system wydarzeń z warunkami, opcjami i efektami

## Instalacja

```bash
# Wymagany: Bun (https://bun.sh)
bun install
```

## Uruchomienie

### Test konsolowy
```bash
bun run polsim-engine/src/test-console.ts
```

### Testy jednostkowe
```bash
bun test
```

## Struktura projektu

```
polsim-engine/
├── src/
│   ├── core/           # Rdzeń silnika
│   │   ├── types.ts    # Typy i interfejsy
│   │   ├── Agent.ts    # Klasa agenta
│   │   ├── Order.ts    # System rozkazów
│   │   ├── Indicator.ts # System wskaźników
│   │   ├── Institution.ts # Instytucje
│   │   ├── GameState.ts # Stan gry
│   │   ├── Engine.ts   # Główny silnik
│   │   └── index.ts    # Eksporty
│   ├── systems/        # Systemy (filary)
│   │   ├── politics/   # Filar polityczny
│   │   ├── economy/    # Filar ekonomiczny
│   │   ├── security/   # Bezpieczeństwo
│   │   ├── military/   # Wojsko
│   │   ├── law/        # Prawo
│   │   ├── society/    # Społeczeństwo
│   │   └── diplomacy/  # Dyplomacja
│   ├── config/         # Schematy konfiguracji
│   ├── editor/         # Edytor wizualny (przyszłość)
│   └── runtime/        # Renderer gry (przyszłość)
├── games/              # Przykładowe gry
│   └── demo/           # Gra demonstracyjna
│       ├── config.yaml
│       ├── agents.yaml
│       ├── indicators.yaml
│       ├── institutions.yaml
│       └── events.yaml
└── tests/              # Testy jednostkowe
```

## Technologie

- **TypeScript** - język programowania
- **Bun** - runtime i bundler
- **Zod** - walidacja schematów
- **YAML** - format konfiguracji

## System rozkazów

Formuła rozstrzygania rozkazów:

1. **Czy agent przyjmie rozkaz?**
   ```
   accept_chance = loyalty + (fear × 0.5) - (ambition × conflict_with_goals)
   ```

2. **Jak dobrze wykona?**
   ```
   quality = competence × (resources / required_resources) × random(0.8-1.2)
   ```

3. **Możliwe wyniki:**
   - `success` - quality > 70
   - `partial` - quality 40-70
   - `failure` - quality < 40
   - `sabotage` - loyalty < 30 i ambition > 60
   - `betrayal` - loyalty < 20 i agent ma relację z wrogiem

## System wskaźników

Wskaźniki automatycznie wpływają na siebie nawzajem:

```yaml
- id: corruption
  affects:
    - target: budget
      strength: -0.2      # korupcja zmniejsza budżet
      delay: 0
    - target: support
      strength: -0.2      # korupcja zmniejsza poparcie
      delay: 1            # z opóźnieniem 1 tury
```

## Pętla gry

```
1. Rozstrzygnij rozkazy gracza
2. Przelicz wskaźniki
3. Wykonaj procesy automatyczne
4. Sprawdź warunki eventów
5. AI fakcji podejmuje decyzje
6. Sprawdź win/lose conditions
7. Zwiększ turę
```

## Roadmap

- [x] **Etap 1**: Fundament (tydzień 1-2)
  - [x] Struktura projektu
  - [x] Klasa Agent
  - [x] System rozkazów
  - [x] System wskaźników
  - [x] Pętla gry
  - [x] Test konsolowy

- [ ] **Etap 2**: Filar Polityka (tydzień 3-4)
  - [ ] Akcje polityczne
  - [ ] System eventów
  - [ ] AI frakcji

- [ ] **Etap 3**: Filar Ekonomia (tydzień 5-6)
- [ ] **Etap 4**: Pozostałe filary (tydzień 7-10)
- [ ] **Etap 5**: Edytor wizualny (tydzień 11-14)
- [ ] **Etap 6**: System assetów i layoutu (tydzień 15-18)
- [ ] **Etap 7**: Build system (tydzień 19-20)
- [ ] **Etap 8**: Polish (tydzień 21-22)

## Licencja

MIT

## Autor

PolSim Team
