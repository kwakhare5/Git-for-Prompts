import { describe, it, expect } from 'vitest';
import { parseTestCasesImport } from '../import.js';

describe('@gfp/core Test-Case Import Parser', () => {
  describe('JSON import', () => {
    it('parses an array of test cases with canonical keys and auto-detects JSON', () => {
      const json = JSON.stringify([
        {
          name: 'Onions and milk',
          inputText: '2 kg onions and a litre of milk',
          expectedCriteria: 'Returns onions (2 kg) and milk (1 L)',
        },
        {
          inputText: 'half kilo tomatoes',
          expectedCriteria: 'Returns tomatoes (0.5 kg)',
        },
      ]);

      const cases = parseTestCasesImport(json);
      expect(cases).toEqual([
        {
          name: 'Onions and milk',
          inputText: '2 kg onions and a litre of milk',
          expectedCriteria: 'Returns onions (2 kg) and milk (1 L)',
        },
        {
          name: 'Case 2',
          inputText: 'half kilo tomatoes',
          expectedCriteria: 'Returns tomatoes (0.5 kg)',
        },
      ]);
    });

    it('accepts { testCases: [...] } and { cases: [...] } wrappers and alias keys', () => {
      const wrappedTestCases = JSON.stringify({
        testCases: [
          {
            name: '  ',
            input_text: '1 dozen eggs',
            expected_criteria: 'Returns eggs (12)',
          },
        ],
      });
      expect(parseTestCasesImport(wrappedTestCases, 'json')).toEqual([
        {
          name: 'Case 1',
          inputText: '1 dozen eggs',
          expectedCriteria: 'Returns eggs (12)',
        },
      ]);

      const wrappedCases = JSON.stringify({
        cases: [
          {
            name: 'Bread order',
            input: 'two loaves of brown bread',
            expected: 'Returns brown bread qty 2',
          },
          {
            input: 'butter 500g',
            criteria: 'Returns butter 500g',
          },
        ],
      });
      expect(parseTestCasesImport(wrappedCases)).toEqual([
        {
          name: 'Bread order',
          inputText: 'two loaves of brown bread',
          expectedCriteria: 'Returns brown bread qty 2',
        },
        {
          name: 'Case 2',
          inputText: 'butter 500g',
          expectedCriteria: 'Returns butter 500g',
        },
      ]);
    });

    it('rejects empty JSON arrays, invalid JSON, and items missing input or criteria', () => {
      expect(() => parseTestCasesImport('[]')).toThrow(/no test cases/i);
      expect(() => parseTestCasesImport('{"testCases": []}')).toThrow(/no test cases/i);
      expect(() => parseTestCasesImport('{bad json')).toThrow(/invalid json/i);
      expect(() => parseTestCasesImport('{"foo": []}')).toThrow(/testCases|cases/i);
      expect(() =>
        parseTestCasesImport(JSON.stringify([{ name: 'No input', expected: 'crit' }]))
      ).toThrow(/missing.*input/i);
      expect(() =>
        parseTestCasesImport(JSON.stringify([{ name: 'No crit', input: '2 onions' }]))
      ).toThrow(/missing.*criteria/i);
    });
  });

  describe('CSV import (RFC 4180)', () => {
    it('parses standard CSV and matches header aliases case-insensitively', () => {
      const csv = [
        'Name,Input_Text,Expected_Criteria',
        'Case A,2 kg onions,Returns 2 kg onions',
        ',1 L milk,Returns 1 L milk',
      ].join('\n');

      expect(parseTestCasesImport(csv)).toEqual([
        {
          name: 'Case A',
          inputText: '2 kg onions',
          expectedCriteria: 'Returns 2 kg onions',
        },
        {
          name: 'Case 2',
          inputText: '1 L milk',
          expectedCriteria: 'Returns 1 L milk',
        },
      ]);
    });

    it('handles missing name column and alternative headers (InputText / Expected)', () => {
      const csv = 'InputText,EXPECTED\n"apples",Must list apples\n';
      expect(parseTestCasesImport(csv, 'csv')).toEqual([
        {
          name: 'Case 1',
          inputText: 'apples',
          expectedCriteria: 'Must list apples',
        },
      ]);
    });

    it('handles UTF-8 BOM, CRLF, commas, escaped quotes, and multiline quoted fields', () => {
      const csv =
        '\uFEFFname,input,criteria\r\n' +
        '"Quoted, ""Special"" Case","Line 1\r\nLine 2, with comma","Must handle ""quotes""\nand newlines"\r\n' +
        'Simple,bananas,Returns bananas\r\n';

      const cases = parseTestCasesImport(csv);
      expect(cases).toEqual([
        {
          name: 'Quoted, "Special" Case',
          inputText: 'Line 1\r\nLine 2, with comma',
          expectedCriteria: 'Must handle "quotes"\nand newlines',
        },
        {
          name: 'Simple',
          inputText: 'bananas',
          expectedCriteria: 'Returns bananas',
        },
      ]);
    });

    it('rejects empty CSV, unclosed quotes, missing columns, and missing row values', () => {
      expect(() => parseTestCasesImport('')).toThrow(/empty/i);
      expect(() => parseTestCasesImport('name,input,criteria\n')).toThrow(/no test cases/i);
      expect(() => parseTestCasesImport('name,input,criteria\n"unclosed,a,b')).toThrow(
        /unclosed quoted/i
      );
      expect(() => parseTestCasesImport('name,input,criteria\n"bad"char,a,b')).toThrow(
        /unexpected character/i
      );
      expect(() => parseTestCasesImport('name,input\nA,hello')).toThrow(/missing required column/i);
      expect(() => parseTestCasesImport('name,input,criteria\nA,   ,must pass')).toThrow(
        /missing.*input/i
      );
      expect(() => parseTestCasesImport('name,input,criteria\nA,hello,   ')).toThrow(
        /missing.*criteria/i
      );
    });
  });
});
