// Macaulay2 functions that the page adds. The session code shows the ones it uses.
const HELPERS = {
  graphLeads: String.raw`graphLeads = f -> (
    S := target f; R := source f; s := numgens S; r := numgens R; k := coefficientRing S;
    Z := getSymbol "zz"; G := k(monoid[Z_1 .. Z_(s+r), MonomialOrder => Eliminate s]);
    up := map(G, ambient S, apply(s, i -> G_i));
    J := up ideal S + ideal apply(r, j -> G_(s+j) - up lift(f R_j, ambient S));
    (G, s, J))`,
  isSurjectiveMap: String.raw`isSurjectiveMap = f -> (
    (G, s, J) := graphLeads f; all(s, i -> all(flatten entries monomials(G_i % J), m -> all(s, j -> degree(G_j, m) == 0))))`,
  isFiniteMap: String.raw`isFiniteMap = f -> (
    (G, s, J) := graphLeads f; L := flatten entries leadTerm generators gb J;
    all(s, i -> any(L, m -> support m == {G_i} or isConstant m)))`,
  noetherParameters: String.raw`noetherParameters = I -> (
    setRandomSeed 7; needsPackage "NoetherNormalization"; use ring I; (f, J, X) := (value "noetherNormalization") I;
    g := inverse f; apply(X, v -> g v))`,
  localAt: String.raw`localAt = (I, P) -> (
    if not isSubset(I, P) then ideal(1_(ring I)) else intersect select(primaryDecomposition I, Q -> isSubset(Q, P)))`,
  localDim: String.raw`localDim = (I, P) -> (
    J := localAt(I, P); if J == 1 then -1 else codim P - min apply(minimalPrimes J, codim))`,
  localLength: String.raw`localLength = (M, P) -> (
    J := localAt(annihilator M, P); if J == 1 then return 0; if localDim(J, P) > 0 then return infinity;
    degree(M / (J * M)) // degree comodule P)`,
  localDepth: String.raw`localDepth = (M, P) -> (
    R := ring M; for i from 0 to codim P do if rank(Ext^i(comodule P, M) ** (R/P)) > 0 then return i; infinity)`,
  toOrigin: String.raw`toOrigin = (I, P) -> (
    R := ring I; a := apply(gens R, x -> x % P); if not all(a, c -> isConstant c) then error "this needs a point with coordinates in the field";
    (map(R, R, apply(numgens R, i -> R_i + a#i))) I)`,
  localCohomologyDims: String.raw`localCohomologyDims = M -> (
    R := ring M; n := numgens R; w := sum(gens R, x -> first degree x);
    E := apply(n+1, i -> prune Ext^(n-i)(M, R^{-w})); L := select(n+1, i -> E#i != 0); if #L == 0 then return {{0, 0}, {}};
    top := max apply(L, i -> -min apply(degrees E#i, first)); lo := min(top - 8, -3); hi := max(top, 0);
    {{lo, hi}, apply(L, i -> {i, -min apply(degrees E#i, first), apply(toList(lo..hi), d -> hilbertFunction(-d, E#i)), E#i})})`,
  sheafCohomologyDims: String.raw`sheafCohomologyDims = (M, lo, hi) -> (
    R := ring M; n := numgens R; w := sum(gens R, x -> first degree x); h := (i, d) -> hilbertFunction(-d, Ext^(n-i)(M, R^{-w}));
    apply(max(1, dim M), i -> apply(toList(lo..hi), d -> if i == 0 then hilbertFunction(d, M) - h(0, d) + h(1, d) else h(i+1, d))))`,
  localCohomologySupport: String.raw`localCohomologySupport = I -> (
    R := ring I; n := numgens R; if I == 0 then return {0}; if I == 1 then return {};
    if all(I_*, f -> size f == 1) then (J := radical monomialIdeal I; return select(n+1, i -> Ext^i(comodule ideal J, R^1) != 0));
    J0 := trim radical I; r := min(numgens J0, n); P := minimalPrimes J0; yes := unique sort apply(P, codim); g := min yes;
    maybe := select(toList(g..r), i -> not member(i, yes) and i != n);
    if member(n-1, maybe) and isHomogeneous J0 then (
        E := i -> Ext^(n-i)(comodule J0, R^{-sum(gens R, x -> first degree x)}); c := hilbertFunction(0, comodule J0) - hilbertFunction(0, E 0) + hilbertFunction(0, E 1);
        maybe = delete(n-1, maybe); if c > 1 then yes = sort append(yes, n-1));
    if #maybe == 0 then return yes;
    if char R != 0 or n > 3 then error("we know that it is nonzero for i = " | demark(", ", apply(yes, toString)) | ", but we cannot decide i = " | demark(", ", apply(maybe, toString)));
    needsPackage "Dmodules"; X := getSymbol "X"; D := getSymbol "D";
    W := (coefficientRing R)(monoid[(apply(n, i -> X_i)) | (apply(n, i -> D_i)), WeylAlgebra => apply(n, i -> X_i => D_i)]);
    H := (value "localCohom") ideal apply(I_*, f -> (map(W, R, apply(n, i -> W_i))) f); sort select(keys H, i -> H#i != 0))`,
  chainMapOf: String.raw`chainMapOf = (f, C, D) -> map(D, C, i -> map(D_i, C_i, f_i))`,
  chainMapFrom: String.raw`chainMapFrom = (C, D, L) -> (
    lo := (concentration C)#0; f := map(D, C, i -> if i-lo < #L and i >= lo then (
        if numRows L#(i-lo) != rank D_i or numColumns L#(i-lo) != rank C_i then error("in degree " | toString i | " the matrix should have " | toString rank D_i | " rows and " | toString rank C_i | " columns");
        map(D_i, C_i, L#(i-lo))) else map(D_i, C_i, 0));
    if not isCommutative f then error "the squares do not commute, so this is not a chain map"; f)`,
  coneSequence: String.raw`coneSequence = f -> (
    K := cone f; (lo, hi) := concentration K; apply(reverse toList(lo..hi), i -> {i, prune HH_i source f, prune HH_i target f, prune HH_i K}))`,
  localPart: String.raw`localPart = I -> (
    R := ring I; m := ideal vars R;
    if not isSubset(I, m) then ideal(1_R) else if isHomogeneous I then I
    else intersect select(primaryDecomposition I, Q -> isSubset(Q, m)))`,
  maximalRegularSequence: String.raw`maximalRegularSequence = I -> (
    setRandomSeed 7; R := ring I; g := select(flatten entries generators I, f -> f != 0);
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
  cellularComplex: String.raw`cellularComplex = (I, S) -> (
    R := ring I; g := flatten entries generators I; n := #S - 1;
    m := s -> if #s == 0 then 1_R else fold(lcm, apply(s, i -> g#i));
    F := apply(n+1, k -> R^(apply(S#k, s -> -degree m s)));
    if n < 1 then complex F#0 else complex apply(toList(1..n), k -> map(F#(k-1), F#k, (i,j) -> (
        s := S#k#j; t := S#(k-1)#i;
        if isSubset(t, s) then (-1)^(position(s, a -> not member(a, t))) * (m s // m t) else 0_R))))`,
  grade: String.raw`grade = I -> (
    R := ring I; M := comodule I; if M == 0 then return infinity; n := 0; while Ext^n(M, R^1) == 0 do n = n+1; n)`,
  primePicture: String.raw`primePicture = (R, L, E) -> (
    q := R =!= ZZ and isQuotientRing R; P := if q then ambient R else R; B := if q then ideal R else ideal(0_P);
    down := J -> if q then trim(B + ideal lift(generators J, P)) else J; one := ideal(1_P); n := if R === ZZ then 1 else numgens P;
    over := primesOver;
    new' := (A, N) -> (for p in N do if not any(A, a -> a == p) then A = append(A, p); A);
    C := apply(L, down); S := new'({}, over B); scan(C | {null}, J -> if J =!= null then S = new'(S, over J)); S = new'(S, select(apply(E, down), p -> isSubset(B, p)));
    if R =!= ZZ and n <= 3 and #S < 9 then for s in subsets(S, 2) do if not isSubset(s#0, s#1) and not isSubset(s#1, s#0) then S = new'(S, over(s#0 + s#1));
    if #S > 24 then error "there are too many primes to draw";
    qs := X -> "[" | demark(",", X) | "]"; str := X -> qs apply(X, x -> format toString x); num := J -> rsort flatten entries generators J;
    co := J -> (f := (flatten entries generators gb J)#0; x := first support f; str apply(1 + degree(x, f), i -> coefficient(x^i, f)));
    el := p -> if R === ZZ or coefficientRing P =!= QQ or codim p < n or n > 3 then "[]" else if n == 1 then qs {co p} else qs apply(n, i -> co eliminate(drop(gens P, {i,i}), p));
    "{\"b\":" | str num B | ",\"c\":" | qs apply(C, J -> str num J) | ",\"p\":" | qs apply(S, p -> (t := num trim p; "{\"s\":" | str t | ",\"x\":" | qs apply(t, f -> format texMath f) | ",\"h\":" | toString(if R === ZZ then (if p == 0 then 0 else 1) else codim p)
        | ",\"d\":" | toString number(C, J -> isSubset(J, p)) | ",\"e\":" | el p | ",\"w\":" | toString(#C == 1 and isSubset(p, C#0)) | ",\"up\":" | qs apply(select(#S, i -> S#i != p and isSubset(p, S#i)), toString) | "}")) | "}")`,
  fiberIdeals: String.raw`fiberIdeals = M -> (A := presentation M; n := numRows A; if n > 8 or numColumns A > 12 then error "this presentation is too large to draw its fibers"; apply(n, j -> if n-j > numColumns A then ideal(0_(ring M)) else minors(n-j, A)))`,
  idealFacts: String.raw`idealFacts = I -> (
    if I == ideal(1_(ring I)) then return {"one"}; p := isPrime I; r := p or radical I == I;
    {if p then "prime" else "no", if r then "radical" else "no", toString isHomogeneous I, toString dim I, toString codim I} | (if p then {} else zeroDivisorPair I) | (if r then {} else nilpotentElement I))`,
  isContained: String.raw`isContained = (A, B) -> if instance(A, Ideal) then isSubset(A, B) else ambient A === ambient B and isSubset(image(generators A | relations A), image(generators B | relations B))`,
  primesOver: String.raw`primesOver = J -> (
    R := ring J; if J == ideal(1_R) then {} else if R =!= ZZ then inOrder minimalPrimes J else if J == 0 then {ideal(0_ZZ)} else (
    g := abs (generators gb J)_(0,0); apply(toList factor g, a -> ideal(a#0))))`,
  primeChain: String.raw`primeChain = I -> (
    R := ring I; Q := select(primesOver ideal(0_R), p -> isSubset(p, I)); L := if #Q == 0 then {} else {Q#0}; again := #L > 0;
    while again do (again = false; for f in flatten entries generators I do if not isSubset(ideal f, last L) then (
        N := select(primesOver(last L + ideal f), p -> isSubset(p, I)); if #N > 0 then (L = append(L, N#0); again = true; break)));
    A := primesOver I; if #A == 0 then return L; p := A#(minPosition apply(A, P -> if R === ZZ then 0 else codim P)); if #L == 0 or last L != p then L = append(L, p);
    while true do (
        e := if R === ZZ then (if p == 0 then {2} else {}) else if dim p == 0 then {} else elementOfLargerIdeal p; if #e == 0 then break;
        p = (primesOver(p + ideal(e#0)))#0; L = append(L, p));
    L)`,
  primeFiltration: String.raw`primeFiltration = M -> (
    R := ring M; G := generators M; r := relations M; n := map(target G, R^0, 0); out := {{subquotient(n, r), ""}}; Q := M;
    while Q != 0 do (
        if #out > 14 then error "this filtration has more than 14 steps";
        p := if R === ZZ then (t := select(invariantFactors Q, a -> a != 0); if #t == 0 then ideal(0_ZZ) else ideal((first toList factor abs t#0)#0)) else last sort(associatedPrimes Q, P -> codim P);
        K := if p == 0 then Q else (image map(Q, R^0, 0)) : p; g := generators K; bad := image(r | n);
        j := position(toList(0..numColumns g - 1), j -> not isSubset(image g_{j}, bad)); n = n | g_{j};
        out = append(out, {subquotient(n, r), p}); Q = subquotient(G, r | n));
    reverse out)`,
  powerFiltration: String.raw`powerFiltration = (M, k) -> (
    R := ring M; m := ideal vars R; K := coefficientRing R; apply(k, i -> (N := if i == 0 then M else m^i * M; A := presentation N; {N, numRows A - rank sub(sub(A, apply(gens R, x -> x => 0_R)), K)})))`,
  projectivePicture: String.raw`projectivePicture = (I, k) -> (
    R := ring I; n := numgens R; v := getSymbol "chart"; S := (coefficientRing R)[v_0..v_(n-2)];
    J := (map(S, R, insert(k, 1_S, gens S))) I; L := select(minimalPrimes I, P -> dim P > 0); qs := X -> "[" | demark(",", X) | "]";
    "{\"cone\":" | qs apply(L, P -> "{\"h\":" | toString codim P | ",\"s\":" | qs apply(flatten entries generators P, f -> format toString f) | "}") | ",\"chart\":" | primePicture(S, {J}, {}) | "}")`,
  imageOfSubmodule: String.raw`imageOfSubmodule = (f, K) -> (
    M := source f; N := target f; C := ((generators K) // (generators M | relations M))^(toList(0..numgens M - 1));
    subquotient(generators N * matrix f * C, relations N))`,
  preimageOfSubmodule: String.raw`preimageOfSubmodule = (f, L) -> (
    N := target f; Q := subquotient(generators N, relations N | generators L); kernel map(Q, source f, matrix f))`,
  matrixAt: String.raw`matrixAt = (M, p) -> (
    A := presentation M; P := ring p; if ring A =!= P then A = lift(A, P); map(P^(numRows A), P^(numColumns A), (i, j) -> A_(i,j) % p))`,
  inOrder: String.raw`inOrder = L -> apply(L, P -> if P == 0 then P else ideal rsort flatten entries generators trim P)`,
  smithForm: String.raw`smithForm = A -> (
    R := ring A; m := numRows A; n := numColumns A; M := new MutableList from entries A; P := new MutableList from entries id_(R^m); Q := new MutableList from entries id_(R^n); r := 0;
    size0 := f -> if R === ZZ then abs f else first degree f;
    rowSwap := (i,j) -> (t := M#i; M#i = M#j; M#j = t; t = P#i; P#i = P#j; P#j = t); rowAdd := (i,j,c) -> (M#i = M#i + c * M#j; P#i = P#i + c * P#j);
    colSwap := (i,j) -> (scan(m, k -> M#k = switch(i,j,M#k)); scan(n, k -> Q#k = switch(i,j,Q#k)));
    colAdd := (i,j,c) -> (f := L -> apply(n, l -> if l == i then L#i + c * L#j else L#l); scan(m, k -> M#k = f M#k); scan(n, k -> Q#k = f Q#k));
    while r < min(m,n) do (
        E := select(toList((r,r)..(m-1,n-1)), p -> M#(p#0)#(p#1) != 0); if #E == 0 then break;
        (i,j) := E#(minPosition apply(E, p -> size0 M#(p#0)#(p#1))); if i != r then rowSwap(r,i); if j != r then colSwap(r,j); c := M#r#r;
        for k from r+1 to m-1 do if M#k#r != 0 then rowAdd(k, r, -(M#k#r // c));
        for l from r+1 to n-1 do if M#r#l != 0 then colAdd(l, r, -(M#r#l // c));
        if any(r+1..m-1, k -> M#k#r != 0) or any(r+1..n-1, l -> M#r#l != 0) then continue;
        b := position(toList(r+1..m-1), k -> any(M#k, x -> x % c != 0)); if b =!= null then (rowAdd(r, r+1+b, 1_R); continue);
        u := if R === ZZ then (if c < 0 then -1 else 1) else 1/leadCoefficient c; M#r = u * M#r; P#r = u * P#r; r = r+1);
    {matrix(R, toList M), matrix(R, toList P), matrix(R, toList Q)})`,
  // Sym^n of the cokernel of A: the products of the columns of A with the monomials of degree n-1 in the generators
  symmetricPowerRelations: String.raw`symmetricPowerRelations = (n, A) -> (R := ring A; if n <= 0 then return map(R^1, R^0, 0); m := numRows A; L := compositions(m, n); p := hashTable apply(#L, i -> L#i => i); C := flatten apply(compositions(m, n-1), c -> apply(numColumns A, j -> (v := new MutableList from (#L : 0_R); scan(m, i -> (d := apply(m, k -> if k == i then c#k + 1 else c#k); v#(p#d) = v#(p#d) + A_(i,j))); toList v))); if #C == 0 then map(R^(#L), R^0, 0) else transpose matrix(R, C))`,
  // a functor applied to a map: g is F(f) as Macaulay2 gives it, and A, B are the pruned values of F
  applyMap: String.raw`applyMap = (g, B, A) -> (h := prune g; if numgens A != numColumns matrix h or numgens B != numRows matrix h then error "the generators do not match"; map(B, A, matrix h))`,
  extendModule: String.raw`extendModule = (p, M) -> coker p presentation M`,
  extendMap: String.raw`extendMap = (p, f) -> map(extendModule(p, target f), extendModule(p, source f), p matrix f)`,
  pullbackOf: String.raw`pullbackOf = (f, g) -> ker(f * ((source f ++ source g)^[0]) - g * ((source f ++ source g)^[1]))`,
  pushoutOf: String.raw`pushoutOf = (f, g) -> coker map(target f ++ target g, source f, ((target f ++ target g)_[0]) * f - ((target f ++ target g)_[1]) * g)`,
  // the connecting map ker c -> coker a of the snake lemma: lift along g, apply b, lift along f1. K = ker c, C = coker a
  snakeMap: String.raw`snakeMap = (f1, g, b, K, C) -> (B := source g; F := cover K; h := map(cover B, F, (map(target g, F, generators K)) // map(target g, cover B, matrix g)); l := map(target b, F, matrix b * matrix h); map(C, K, matrix(l // map(target b, cover source f1, matrix f1))))`,
  snakeRows: String.raw`snakeRows = (f, g, f1, g1, a, b, c) -> (if g * f != 0 or homology(g, f) != 0 then error "the top row is not exact"; if coker g != 0 then error "the last map of the top row is not surjective"; if g1 * f1 != 0 or homology(g1, f1) != 0 then error "the bottom row is not exact"; if ker f1 != 0 then error "the first map of the bottom row is not injective"; if b * f != f1 * a or c * g != g1 * b then error "the squares do not commute")`
};
