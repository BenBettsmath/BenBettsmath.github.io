// Macaulay2 functions that the page adds. The session code shows the ones it uses.
const HELPERS = {
  maximalRegularSequence: String.raw`maximalRegularSequence = I -> (
    R := ring I; g := select(flatten entries generators I, f -> f != 0);
    if I == ideal(1_R) then error "a regular sequence needs a proper ideal";
    J := ideal(0_R); out := {}; h := isHomogeneous I;
    good := f -> f != 0 and (J : ideal f) == J;
    while (J : I) == J do (
        f := null; same := (a, b) -> not h or degree a == degree b;
        for a in g do if good a then (f = a; break);
        if f === null and #g < 9 then for s in select(subsets g, s -> #s > 1 and all(s, a -> same(a, s#0))) do if good(sum s) then (f = sum s; break);
        t := 0;
        while f === null and t < 200 do (
            t = t + 1; d := max apply(g, a -> first degree a) + t // 20;
            a := if h then (generators I * random(source generators I, R^{-d}))_(0,0) else sum(g, b -> random(-t-1, t+1) * b);
            if good a then f = a);
        if f === null then error "no nonzerodivisor was found, try a larger field";
        out = append(out, f); J = ideal out);
    out)`,
  euclideanGCD: String.raw`euclideanGCD = (a, b) -> (
    while b != 0 do (a, b) = (b, a % b);
    if ring a === ZZ then abs a else if a == 0 then a else (1/leadCoefficient a) * a)`,
  diagonalEntries: String.raw`diagonalEntries = A -> (
    M := new MutableList from entries A; m := numRows A; n := numColumns A; D := {}; r := 0;
    size0 := f -> if ring f === ZZ then abs f else first degree f;
    while r < min(m, n) do (
        P := select(toList((r,r)..(m-1,n-1)), p -> M#(p#0)#(p#1) != 0); if #P == 0 then break;
        (i, j) := P#(minPosition apply(P, p -> size0 M#(p#0)#(p#1)));
        t := M#r; M#r = M#i; M#i = t; scan(m, k -> M#k = switch(r, j, M#k)); c := M#r#r;
        for k from r+1 to m-1 do (q := M#k#r // c; M#k = M#k - apply(M#r, x -> q * x));
        Q := apply(n, l -> if l > r then M#r#l // c else 0_(ring A));
        scan(m, k -> (y := M#k#r; M#k = M#k - apply(Q, x -> x * y)));
        if all(r+1..m-1, k -> M#k#r == 0) and all(r+1..n-1, l -> M#r#l == 0) then (D = append(D, c); r = r+1));
    D)`,
  rowReduce: String.raw`rowReduce = A -> (
    M := new MutableList from entries A; m := numRows A; r := 0;
    for j from 0 to numColumns A - 1 do (
        i := position(toList(r..m-1), k -> M#k#j != 0); if i === null then continue;
        t := M#r; M#r = M#(r+i); M#(r+i) = t; c := 1/(M#r#j); M#r = apply(M#r, x -> c * x);
        for k from 0 to m-1 do if k != r then (y := M#k#j; M#k = M#k - apply(M#r, x -> y * x));
        r = r+1; if r == m then break);
    matrix(ring A, toList M))`,
  invariantFactors: String.raw`invariantFactors = M -> (
    R := ring M; A := presentation M; n := numRows A; one := f -> if R === ZZ then abs f else if f == 0 then f else (1/leadCoefficient f) * f;
    L := new MutableList from diagonalEntries A;
    for i from 0 to #L-1 do for j from i+1 to #L-1 do (g := euclideanGCD(L#i, L#j); m := (L#i * L#j) // g; L#i = g; L#j = m);
    D := apply(toList L, one); select(D, f -> not isUnit f) | toList((n - #D) : 0_R))`,
  polynomialRing: String.raw`polynomialRing = memoize(k -> k[getSymbol "x"])`,
  characteristicPolynomial: String.raw`characteristicPolynomial = A -> (
    P := polynomialRing(if ring A === ZZ then QQ else ring A); det(P_0 * id_(P^(numRows A)) - sub(A, P)))`,
  similarityFactors: String.raw`similarityFactors = A -> (
    P := polynomialRing(if ring A === ZZ then QQ else ring A); invariantFactors coker(P_0 * id_(P^(numRows A)) - sub(A, P)))`,
  companionMatrix: String.raw`companionMatrix = f -> (
    P := ring f; k := coefficientRing P; n := first degree f; f = (1/leadCoefficient f) * f;
    matrix(k, apply(n, i -> apply(n, j -> if j == n-1 then -coefficient(P_0^i, f) else if i == j+1 then 1_k else 0_k))))`,
  rationalCanonicalForm: String.raw`rationalCanonicalForm = A -> directSum apply(similarityFactors A, companionMatrix)`,
  jordanForm: String.raw`jordanForm = A -> (
    B := {};
    for f in similarityFactors A do for q in toList factor f do if first degree q#0 > 0 then (
        if first degree q#0 > 1 then error "the characteristic polynomial does not split over this field, so there is no Jordan form over it";
        k := coefficientRing ring f; c := -coefficient(1_(ring f), q#0) / leadCoefficient q#0; m := q#1;
        B = append(B, matrix(k, apply(m, i -> apply(m, j -> if i == j then c else if j == i+1 then 1_k else 0_k)))));
    directSum B)`,
  polynomialResultant: String.raw`polynomialResultant = (f, g) -> (
    x := (ring f)_0; n := first degree f; e := first degree g; C := companionMatrix f; k := coefficientRing ring f;
    (leadCoefficient f)^e * det sum(e+1, i -> coefficient(x^i, g) * C^i))`,
  polynomialDiscriminant: String.raw`polynomialDiscriminant = f -> (
    n := first degree f; k := coefficientRing ring f; if n < 2 then return 1_k;
    m := (1/leadCoefficient f) * f; g := diff((ring f)_0, m); if g == 0 then return 0_k;
    (-1)^(n*(n-1)//2) * (leadCoefficient f)^(2*n-2) * polynomialResultant(m, g))`,
  multiplicationMatrix: String.raw`multiplicationMatrix = b -> (
    A := ring b; P := ambient A; k := coefficientRing P; d := first degree (ideal A)_0;
    p := j -> lift(b * A_0^j, P);
    transpose matrix(k, apply(d, j -> (q := p j; apply(d, i -> coefficient(P_0^i, q))))))`,
  singularIdeal: String.raw`singularIdeal = I -> (
    L := minimalPrimes I; if #L == 0 then return ideal(1_(ring I));
    S := apply(L, P -> P + minors(codim P, jacobian P)) | apply(subsets(L, 2), s -> s#0 + s#1);
    radical trim intersect S)`,
  rationalPoints: String.raw`rationalPoints = (I, projective) -> (
    R := ring I; k := coefficientRing R; n := numgens R; p := char k; if p^n > 20000 then error "there are too many points to try";
    g := generators I; L := {{}};
    for i from 1 to n do L = flatten apply(L, v -> apply(p, a -> append(v, a)));
    if projective then L = select(L, v -> (w := select(v, a -> a != 0); #w > 0 and w#0 == 1));
    select(L, v -> sub(g, matrix(k, {v})) == 0))`,
  tangentSpace: String.raw`tangentSpace = (I, v, projective) -> (
    R := ring I; k := coefficientRing R; J := radical I; p := matrix(k, {v}); if sub(generators J, p) != 0 then error "this point is not on the variety";
    if projective and p == 0 then error "the coordinates of a point in projective space are not all zero";
    M := transpose sub(jacobian J, p); e := if projective then 1 else 0; w := vars R - (if projective then 0 else sub(p, R));
    here := select(minimalPrimes J, P -> sub(generators P, p) == 0);
    {numgens R - rank M - e, max apply(here, dim) - e, trim ideal(sub(M, R) * transpose w)})`,
  projectiveClosure: String.raw`projectiveClosure = (I, S) -> (
    n := numgens S - 1; f := map(S, ring I, apply(n, i -> S_i)); J := f I; if J == 0 then J else saturate(ideal homogenize(generators J, S_n), ideal S_n))`,
  simplest: String.raw`simplest = L -> if ring L#0 === ZZ then L#0 else L#(minPosition apply(L, f -> (size f, first degree f)))`,
  zeroDivisorPair: String.raw`zeroDivisorPair = I -> (
    P := (select(associatedPrimes I, P -> P != I))#0; out := J -> simplest select(flatten entries generators J, f -> f % I != 0);
    {out(I : P), out P})`,
  nilpotentElement: String.raw`nilpotentElement = I -> (
    f := simplest select(flatten entries generators radical I, f -> f % I != 0); n := 2; while f^n % I != 0 do n = n+1; {f, n})`,
  elementOfLargerIdeal: String.raw`elementOfLargerIdeal = I -> (
    R := ring I; for c in {0,1,-1,2,-2,3} do for x in gens R do (f := x - c; if f % I != 0 and I + ideal f != ideal(1_R) then return {f}); {})`,
  notPrimaryPair: String.raw`notPrimaryPair = I -> (
    r := radical I; P := (select(associatedPrimes I, P -> P != r))#0;
    {simplest select(flatten entries generators(I : P), f -> f % I != 0), simplest select(flatten entries generators P, g -> g % r != 0)})`,
  combination: String.raw`combination = (f, I) -> (
    g := flatten entries generators I; c := flatten entries(matrix{{f}} // generators I); select(apply(#g, i -> {c#i, g#i}), p -> p#0 != 0))`,
  notContained: String.raw`notContained = (I, J) -> (f := simplest select(flatten entries generators I, f -> f % J != 0); {f, f % J})`,
  nonzerodivisor: String.raw`nonzerodivisor = S -> (
    v := gens S; zero := ideal(0_S); L := v | (if #v < 9 then apply(select(subsets v, s -> #s > 1), sum) else {}) | flatten apply({1,-1,2,-2,3}, c -> apply(v, x -> x - c));
    for f in L do if f != 0 and ideal f != ideal(1_S) and (zero : ideal f) == zero then return f;
    s := select(flatten entries generators(zero : ideal v), f -> f != 0);
    if #s > 0 then error("there is none in the ideal of the variables, because " | toString first s | " times each variable is 0") else error "every nonzerodivisor we tried has an inverse")`,
  taylorComplex: String.raw`taylorComplex = I -> (
    R := ring I; g := flatten entries generators I; n := #g;
    if not all(g, m -> size m == 1) then error "the Taylor complex needs monomial generators";
    if n > 7 then error "the Taylor complex here takes at most 7 generators";
    S := apply(n+1, k -> subsets(n, k));
    m := s -> if #s == 0 then 1_R else fold(lcm, apply(s, i -> g#i));
    F := apply(n+1, k -> R^(apply(S#k, s -> -degree m s)));
    complex apply(toList(1..n), k -> map(F#(k-1), F#k, (i,j) -> (
        s := S#k#j; t := S#(k-1)#i;
        if isSubset(t, s) then (-1)^(position(s, a -> not member(a, t))) * (m s // m t) else 0_R))))`,
  grade: String.raw`grade = I -> (
    R := ring I; M := comodule I; if M == 0 then return infinity; n := 0; while Ext^n(M, R^1) == 0 do n = n+1; n)`
};
