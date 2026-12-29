import type { Answers } from ".";

const F = String.raw;
export const g8: Answers = {
  27: {
    ex3: F`The graph consists of five separate points: $(-2,3),\ (-1,-2),\ (0,3),\ (1,-1),\ (2,1)$.`,
    ex4b: F`From O, go left or right by the first coordinate and up or down by the second. A is up and to the left of O (Quadrant II), B up and to the right (I), C down and to the left (III), D down and to the right (IV).`,
  },
  30: {
    ex1: "Possible outcomes: 1, 2, 3, 4, 5, 6. Favourable outcomes: A: 4, 6. B: 1, 2, 3, 4. C: 1, 3, 5.",
    ex2: "Possible outcomes: 1, 2, 3, …, 12. Favourable outcomes: A: 2, 4, 6, 8, 10, 12. B: 2, 3, 5, 7, 11. C: 1, 4, 9.",
    ex3: F`Label the books $N_{1},\ldots ,N_{4}$ (novels), $H_{1},\ldots ,H_{5}$ (history), $S_{1},S_{2},S_{3}$ (science) and $M_{1},\ldots ,M_{4}$ (mathematics): 16 possible outcomes. a) $N_{1},\ldots ,N_{4}$ (4 outcomes). b) $S_{1},S_{2},S_{3},M_{1},\ldots ,M_{4}$ (7 outcomes). c) All the novels, science books and mathematics books (11 outcomes).`,
    ex4: F`11 possible outcomes, one for each position: $M_{1},A_{2},T_{3},H_{4},E_{5},M_{6},A_{7},T_{8},I_{9},C_{10},S_{11}$. Favourable to “a vowel”: $A_{2},E_{5},A_{7},I_{9}$.`,
    ex5: "Possible outcomes (first coin, second coin): HH, HT, TH, TT. Favourable outcomes: HT, TH.",
    ex6: F`The possible outcomes are the pairs $(a,b)$ with $a$ and $b$ from 1 to 6: 36 pairs. Favourable outcomes: $(1,6),(2,5),(3,4),(4,3),(5,2),(6,1)$.`,
  },
  31: {
    ex1: F`a) 4, 8, 12, 16, 20: $\frac{5}{20}=\frac{1}{4}$. b) There are 8 primes (2, 3, 5, 7, 11, 13, 17, 19), so 12 numbers are not prime: $\frac{12}{20}=\frac{3}{5}$.`,
    ex2: F`There are 15 sweets. a) $\frac{5}{15}=\frac{1}{3}$. b) $\frac{8}{15}$. c) $\frac{7}{15}$. d) $\frac{12}{15}=\frac{4}{5}$.`,
    ex3: F`a) 11, 13, 15, 17, 19, 21, 23: $\frac{7}{15}$. b) 11, 13, 17, 19, 23: $\frac{5}{15}=\frac{1}{3}$.`,
    ex4: F`a) $\frac{2}{12}=\frac{1}{6}$. b) One sector of 500, two of 1000 and one of 2000: $\frac{4}{12}=\frac{1}{3}$.`,
    ex5: F`a) 1, 2, 3, 6: $\frac{4}{6}=\frac{2}{3}$. b) 5, 6: $\frac{2}{6}=\frac{1}{3}$. c) 2, 3, 5, 6: $\frac{4}{6}=\frac{2}{3}$.`,
    ex6: F`Now there are 20 books. Let $x$ be the original number of novels: $\frac{x+5}{20}=\frac{3}{4}$, so $x+5=15$ and $x=10$ novels.`,
    ex7: F`The colours are not equally likely, because there are different numbers of marbles of each colour. Each of the 17 marbles is equally likely, so $P(\text{red})=\frac{8}{17}$.`,
  },
  32: {
    ex1: F`$\frac{712}{712+1035+1085}=\frac{712}{2832}\approx 0.25$.`,
    ex2: F`$\frac{217}{365}\approx 0.59$.`,
    ex3: F`Girls: $240\,000-123\,120=116\,880$. $\frac{116\,880}{240\,000}=0.487$.`,
    ex4: F`Completely inside a tile: $\frac{113}{145}\approx 0.78$. On an edge: $\frac{32}{145}\approx 0.22$.`,
    ex5: F`a) $\frac{14}{20}=0.7$. b) $\frac{3}{20}=0.15$. c) $\frac{1+1+1}{20}=0.15$.`,
    ex6: F`$\frac{5}{600}=\frac{1}{120}\approx 0.008$. Among 1,500 units: $1500\cdot \frac{1}{120}=12.5$, so about 12 or 13 units.`,
    ex7: F`a) Even sums occurred $3+9+14+13+8+4=51$ times: $120\cdot 0.51\approx 61$ times. b) Prime sums (2, 3, 5, 7, 11) occurred $3+5+10+16+7=41$ times: $120\cdot 0.41\approx 49$ times. c) Sums greater than 7 occurred $13+11+8+7+4=43$ times: $120\cdot 0.43\approx 52$ times.`,
  },
};
