# Emphasis fixtures

## Standard forms (all should style)

_italic_
_italic_
**bold**
**bold**
_**both bold and italic**_
_**both bold and italic**_

## Nested strong containing italic (should nest)

**foo _bar_ baz**

## Intraword underscores — MUST stay literal (snake_case protection)

MAX_BG_TASKS_PER_SESSION
foo_bar_baz
a__b__c
__foo__bar
foo_bar_
_foo_bar
_пристаням_стремятся

## Intraword asterisks — MUST emphasize (CommonMark flanking)

a*b*c
foo*bar*baz
foo**bar**baz

## Underscore spans inert inner runs (should style across them)

_foo_bar_baz_
