# ============================================================================
#  Makefile – IoT Dashboard (Smart Home)
#
#  Všetky ciele volajú Node.js skripty v adresári scripts/, preto fungujú
#  rovnako na Windows (cmd/PowerShell) aj na Linuxe (GitHub Actions).
#
#  Použitie:  make <cieľ>        napr.  make test
#             make run PORT=8080 (iný port servera)
# ============================================================================

NODE  ?= node
PORT  ?= 8000
TESTS := $(wildcard tests/*.test.js)

# Predvolený cieľ pri spustení samotného "make"
.DEFAULT_GOAL := help

# Ciele, ktoré nie sú názvami súborov
.PHONY: help run check test build clean all

## help:  zobrazí dostupné príkazy
help:
	@echo Dostupne prikazy:
	@echo   make help   - zobrazi tento zoznam
	@echo   make run    - spusti lokalny webovy server na porte $(PORT)
	@echo   make check  - skontroluje syntax HTML, CSS a JavaScriptu
	@echo   make test   - spusti automatizovane testy
	@echo   make build  - pripravi subory na nasadenie do adresara dist/
	@echo   make clean  - odstrani vygenerovane subory dist/
	@echo   make all    - check + test + build

## run:  lokálny webový server (http://localhost:8000), zastavenie Ctrl+C
run:
	$(NODE) scripts/server.js $(PORT)

## check:  kontrola syntaxe zdrojového kódu
check:
	$(NODE) scripts/check.js

## test:  automatizované testy (vstavaný node:test)
test:
	$(NODE) --test $(TESTS)

## build:  najprv kontrola, potom príprava dist/
build: check
	$(NODE) scripts/build.js

## clean:  odstránenie vygenerovaných súborov
clean:
	$(NODE) scripts/clean.js

## all:  celý postup ako v CI
all: check test build
