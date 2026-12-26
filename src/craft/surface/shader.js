/**
 * The painted-surface shader: an extension of three's standard material.
 *
 * It only works in the colour, normal, roughness and occlusion steps, and wraps RE_Direct and
 * RE_IndirectDiffuse. The light, shadow and fog steps stay as the Light team left them.
 *
 * Defines: SURF_BOX (mapped in metres from the object's own position, no UVs needed),
 * SURF_WORLD (the same, from the world position), SURF_UPRIGHT (the painting runs along V),
 * SURF_MOSS, SURF_DAMP, SURF_FUZZ, SURF_SCATTER, SURF_THROUGH, SURF_STRAND, SURF_HIDE, SURF_METAL.
 */

const VERTEX_DECLARATIONS = /* glsl */ `
varying vec3 vSurfWorld;
varying vec3 vSurfUp;
#if defined( SURF_BOX ) || defined( SURF_HIDE )
	varying vec3 vSurfPosition;
	varying vec3 vSurfNormal;
#endif
#ifndef SURF_BOX
	varying vec2 vSurfUv;
	uniform vec2 surfRepeat;
#endif
`;

const VERTEX_MAIN = /* glsl */ `
{
	mat4 surfMatrix = modelMatrix;
	#ifdef USE_INSTANCING
		surfMatrix = modelMatrix * instanceMatrix;
	#endif
	#ifdef USE_BATCHING
		surfMatrix = modelMatrix * batchingMatrix;
	#endif
	vec4 surfWorld = surfMatrix * vec4( transformed, 1.0 );
	vSurfWorld = surfWorld.xyz;
	vSurfUp = normalize( mat3( viewMatrix ) * vec3( 0.0, 1.0, 0.0 ) );
	#if defined( SURF_BOX ) || defined( SURF_HIDE )
		#ifdef SURF_WORLD
			vSurfPosition = surfWorld.xyz;
			vSurfNormal = normalize( mat3( surfMatrix ) * objectNormal );
		#else
			// The rest position, so that the painting stays put on animated models, in metres.
			vec3 surfScale = vec3( length( surfMatrix[0].xyz ), length( surfMatrix[1].xyz ), length( surfMatrix[2].xyz ) );
			vSurfPosition = position * surfScale;
			vSurfNormal = normal / surfScale;
			#if defined( USE_INSTANCING ) || defined( USE_BATCHING )
				// Every copy gets its own piece of the painting.
				vSurfPosition += fract( surfMatrix[3].xyz * vec3( 0.731, 0.517, 0.913 ) ) * 7.0;
			#endif
		#endif
	#endif
	#ifndef SURF_BOX
		vSurfUv = uv * surfRepeat;
	#endif
}
`;

const FRAGMENT_DECLARATIONS = /* glsl */ `
uniform sampler2D surfColor;
uniform sampler2D surfData;
uniform float surfMetres;
uniform float surfRelief;
uniform float surfVariation;
uniform float surfRoughness;
uniform vec3 surfPale;
uniform mat3 surfAxes;
varying vec3 vSurfWorld;
varying vec3 vSurfUp;
#if defined( SURF_BOX ) || defined( SURF_HIDE )
	varying vec3 vSurfPosition;
	varying vec3 vSurfNormal;
#endif
#ifndef SURF_BOX
	varying vec2 vSurfUv;
#endif
#ifdef SURF_MOSS
	uniform float surfMoss;
#endif
#ifdef SURF_DAMP
	uniform vec2 surfDamp;
#endif
#ifdef SURF_FUZZ
	uniform float surfFuzz;
#endif
#ifdef SURF_SCATTER
	uniform vec3 surfScatter;
#endif
#ifdef SURF_THROUGH
	uniform vec3 surfThrough;
#endif
#ifdef SURF_STRAND
	uniform vec3 surfGloss;
	vec3 surfStrand;
#endif
#ifdef SURF_HIDE
	uniform vec3 surfBelly;
	uniform vec3 surfMark;
	uniform vec3 surfDust;
	uniform vec4 surfPattern; // kind, size in metres, strength, seed
#endif

// What the painting says at this pixel, filled in by the colour step.
vec3 surfPaint;
vec3 surfTilt;      // change of the normal, in view space
float surfRough;
float surfHeight;

float surfHash( vec3 p ) {
	p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) );
	p += dot( p, p.yxz + 33.33 );
	return fract( ( p.x + p.y ) * p.z );
}

float surfNoise( vec3 p ) {
	vec3 i = floor( p );
	vec3 f = p - i;
	f = f * f * ( 3.0 - 2.0 * f );
	vec2 o = vec2( 0.0, 1.0 );
	return mix(
		mix( mix( surfHash( i ), surfHash( i + o.yxx ), f.x ), mix( surfHash( i + o.xyx ), surfHash( i + o.yyx ), f.x ), f.y ),
		mix( mix( surfHash( i + o.xxy ), surfHash( i + o.yxy ), f.x ), mix( surfHash( i + o.xyy ), surfHash( i + o.yyy ), f.x ), f.y ), f.z );
}

#ifdef SURF_BOX
	void surfSide( vec2 at, vec2 dx, vec2 dy, vec3 alongU, vec3 alongV, float weight, inout vec3 tilt ) {
		if ( weight < 0.004 ) return;
		#ifdef SURF_UPRIGHT
			at = vec2( -at.y, at.x ); dx = vec2( -dx.y, dx.x ); dy = vec2( -dy.y, dy.x );
			vec3 swap = alongU; alongU = -alongV; alongV = swap;
		#endif
		surfPaint += textureGrad( surfColor, at, dx, dy ).rgb * weight;
		vec4 data = textureGrad( surfData, at, dx, dy );
		vec2 n = data.rg * 2.0 - 1.0;
		tilt += ( alongU * n.x + alongV * n.y ) * weight;
		surfRough += data.b * weight;
		surfHeight += data.a * weight;
	}
#endif

void surfSample( vec3 viewPosition ) {
	surfPaint = vec3( 0.0 );
	surfTilt = vec3( 0.0 );
	surfRough = 0.0;
	surfHeight = 0.0;
	#ifdef SURF_BOX
		// Three flat projections, blended over rounded edges. The x axis here is the grain.
		vec3 p = ( surfAxes * vSurfPosition ) / surfMetres;
		vec3 n = surfAxes * normalize( vSurfNormal );
		vec3 w = pow( abs( n ), vec3( 14.0 ) );
		w /= w.x + w.y + w.z;
		vec3 dx = dFdx( p ), dy = dFdy( p ), tilt = vec3( 0.0 );
		surfSide( p.xy, dx.xy, dy.xy, vec3( 1, 0, 0 ), vec3( 0, 1, 0 ), w.z, tilt );
		surfSide( p.xz + 0.37, dx.xz, dy.xz, vec3( 1, 0, 0 ), vec3( 0, 0, 1 ), w.y, tilt );
		surfSide( p.zy + 0.71, dx.zy, dy.zy, vec3( 0, 0, 1 ), vec3( 0, 1, 0 ), w.x, tilt );
		tilt = tilt * surfAxes; // back to the object's axes
		// Object axes in view space, from how the position changes across the screen.
		#ifdef SURF_WORLD
			surfTilt = ( viewMatrix * vec4( tilt, 0.0 ) ).xyz;
		#else
			vec3 a = dFdx( vSurfPosition ), b = dFdy( vSurfPosition );
			vec3 va = dFdx( viewPosition ), vb = dFdy( viewPosition );
			float aa = dot( a, a ), ab = dot( a, b ), bb = dot( b, b );
			float ta = dot( tilt, a ), tb = dot( tilt, b );
			float det = max( aa * bb - ab * ab, 1e-20 );
			surfTilt = ( va * ( ta * bb - tb * ab ) + vb * ( tb * aa - ta * ab ) ) / det;
		#endif
	#else
		surfPaint = texture2D( surfColor, vSurfUv ).rgb;
		vec4 data = texture2D( surfData, vSurfUv );
		vec3 va = dFdx( viewPosition ), vb = dFdy( viewPosition );
		vec2 ua = dFdx( vSurfUv ), ub = dFdy( vSurfUv );
		float flip = ua.x * ub.y - ua.y * ub.x < 0.0 ? -1.0 : 1.0;
		vec3 alongU = normalize( ( va * ub.y - vb * ua.y ) * flip + 1e-12 );
		vec3 alongV = normalize( ( vb * ua.x - va * ub.x ) * flip + 1e-12 );
		vec2 n = data.rg * 2.0 - 1.0;
		surfTilt = alongU * n.x + alongV * n.y;
		surfRough = data.b;
		surfHeight = data.a;
		#ifdef SURF_STRAND
			surfStrand = alongV;
		#endif
	#endif
	surfTilt *= surfRelief;
}

#ifdef SURF_HIDE
	/** Markings, in the body's own space: 1 bands, 2 dapples, 3 a stripe down the back. */
	float surfMarkings( vec3 p, vec3 n ) {
		float size = surfPattern.y;
		vec3 q = p / size + surfPattern.w * 7.3;
		float ragged = surfNoise( q * 1.8 ) * 0.78 + surfNoise( q * 4.0 ) * 0.10;
		float mark = 0.0;
		if ( surfPattern.x < 1.5 ) {
			float band = sin( q.z * 6.2832 + ragged * 2.6 + abs( p.x ) / size * 1.4 );
			mark = smoothstep( 0.10, 0.42, band - 0.55 * ( 1.0 - smoothstep( -0.5, 0.35, n.y ) ) );
		} else if ( surfPattern.x < 2.5 ) {
			vec3 cell = floor( q * 1.7 ), f = q * 1.7 - cell;
			float near = 9.0;
			for ( int i = 0; i < 27; i ++ ) {
				vec3 o = vec3( float( i % 3 ), float( ( i / 3 ) % 3 ), float( i / 9 ) ) - 1.0;
				vec3 id = cell + o;
				vec3 at = o + 0.2 + 0.6 * vec3( surfHash( id ), surfHash( id + 17.0 ), surfHash( id + 41.0 ) );
				float radius = 0.24 + 0.26 * surfHash( id + 71.0 );
				near = min( near, length( f - at ) / radius );
			}
			mark = smoothstep( 1.06, 0.86, near + ( ragged - 0.44 ) * 0.7 ) * smoothstep( -0.35, 0.3, n.y );
		} else {
			mark = smoothstep( 0.55, 0.80, n.y + ( ragged - 0.44 ) * 0.55 );
		}
		return mark * surfPattern.z;
	}
#endif
`;

const FRAGMENT_COLOR = /* glsl */ `
{
	surfSample( - vViewPosition );
	vec3 paint = surfPaint * surfPale;
	#ifdef SURF_HIDE
		vec3 hn = normalize( vSurfNormal );
		vec3 back = diffuseColor.rgb;
		float under = smoothstep( 0.05, -0.55, hn.y + ( surfNoise( vSurfPosition / surfPattern.y * 1.6 ) - 0.5 ) * 0.5 );
		vec3 body = mix( back, surfBelly, under );
		body = mix( body, surfMark, surfMarkings( vSurfPosition, hn ) );
		// Scale tips are paler and warmer, the skin between them deeper in the same hue.
		float tip = smoothstep( 0.35, 0.95, surfHeight );
		body = mix( body * body * 1.1 + body * 0.18, body, tip );
		diffuseColor.rgb = body;
	#endif
	// Slow changes over metres, warm against cool, so that a repeated painting never looks repeated.
	float slow = surfNoise( vSurfWorld * 0.37 ) * 0.62 + surfNoise( vSurfWorld * 1.31 ) * 0.38 - 0.5;
	float drift = surfNoise( vSurfWorld * 0.23 + 19.0 ) - 0.5;
	paint *= 1.0 + surfVariation * ( slow * 1.1 + vec3( 0.34, 0.02, -0.42 ) * drift );
	diffuseColor.rgb *= paint;
}
`;

const FRAGMENT_NORMAL = /* glsl */ `
#include <normal_fragment_maps>
{
	vec3 smoothNormal = normal;
	normal = normalize( normal + surfTilt );
	#if defined( SURF_MOSS ) || defined( SURF_DAMP )
		float up = dot( smoothNormal, normalize( vSurfUp ) );
		float grit = surfNoise( vSurfWorld * 3.6 ) * 0.75 + surfNoise( vSurfWorld * 8.0 ) * 0.25;
	#endif
	#ifdef SURF_MOSS
		// Settles on tops and in gaps first, and climbs over the high parts as it grows.
		float patchy = surfNoise( vSurfWorld * 1.7 + 5.0 ) * 0.65 + surfNoise( vSurfWorld * 4.3 ) * 0.35;
		float moss = surfMoss * 1.5 - 0.95 + up * 0.55 + ( patchy - 0.5 ) * 1.1 + ( 0.55 - surfHeight ) * 0.85 + ( grit - 0.5 ) * 0.35;
		moss = smoothstep( 0.0, 0.28, moss );
		vec3 mossy = mix( vec3( 0.105, 0.190, 0.028 ), vec3( 0.300, 0.400, 0.062 ), grit * 0.75 + patchy * 0.35 );
		diffuseColor.rgb = mix( diffuseColor.rgb, mossy, moss * 0.92 );
		surfRough = mix( surfRough, 1.0, moss );
		vec3 lumps = vec3( surfNoise( vSurfWorld * 11.0 ), surfNoise( vSurfWorld * 11.0 + 9.0 ), surfNoise( vSurfWorld * 11.0 + 21.0 ) ) - 0.5;
		normal = normalize( mix( normal, smoothNormal + ( viewMatrix * vec4( lumps, 0.0 ) ).xyz * 0.45, moss * 0.8 ) );
		metalnessFactor *= 1.0 - moss;
	#endif
	#ifdef SURF_DAMP
		// Rising damp and splashed mud near the ground: surfDamp is ( ground height, reach ).
		float wet = 1.0 - smoothstep( 0.0, 1.0, ( vSurfWorld.y - surfDamp.x ) / surfDamp.y + ( grit - 0.5 ) * 0.9 );
		diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.62, 0.55, 0.48 ), wet * 0.70 );
		surfRough = mix( surfRough, surfRough * 0.72, wet );
	#endif
	#ifdef SURF_HIDE
		// Dry skin and dust, which show most where the hide turns away.
		float edge = pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 3.0 );
		diffuseColor.rgb = mix( diffuseColor.rgb, surfDust * surfPaint, edge * 0.40 );
	#endif
	#ifdef SURF_METAL
		// Verdigris, rust and dirt in the hollows are not metal.
		metalnessFactor *= 1.0 - smoothstep( 0.58, 0.70, surfRough );
	#endif
	roughnessFactor = clamp( surfRough * surfRoughness, 0.06, 1.0 );
}
`;

const FRAGMENT_LIGHT = /* glsl */ `
#include <lights_physical_pars_fragment>

void surfDirect( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	float facing = dot( geometryNormal, directLight.direction );
	vec3 paint = BRDF_Lambert( material.diffuseColor ) * directLight.color;
	// The painter's edge: light turns warm and saturated just before it falls into shadow.
	float turn = smoothstep( -0.10, 0.12, facing ) * ( 1.0 - smoothstep( 0.05, 0.42, facing ) );
	reflectedLight.directDiffuse += paint * material.diffuseColor * vec3( 0.24, 0.10, 0.04 ) * turn;
	#ifdef SURF_FUZZ
		float rim = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 2.6 );
		reflectedLight.directDiffuse += paint * surfFuzz * ( rim * ( 0.25 + saturate( facing ) ) + 0.22 * saturate( facing + 0.4 ) * ( 1.0 - saturate( facing ) ) );
	#endif
	#ifdef SURF_SCATTER
		// Light that enters and comes out redder past the shadow edge.
		vec3 spread = surfScatter * 0.32;
		vec3 wrapped = saturate( ( facing + spread ) / ( 1.0 + spread ) );
		reflectedLight.directDiffuse += paint * max( wrapped - saturate( facing ), 0.0 ) * 0.7;
	#endif
	#ifdef SURF_THROUGH
		float thin = pow( 1.0 - surfHeight, 1.6 );
		float behind = saturate( - facing );
		float glow = pow( saturate( - dot( geometryViewDir, directLight.direction ) ), 5.0 );
		reflectedLight.directDiffuse += RECIPROCAL_PI * directLight.color * surfThrough * surfPaint * thin * ( behind * 1.5 + glow * 1.2 );
	#endif
	#ifdef SURF_STRAND
		// Two bands of shine across the strands, the second one wider and tinted by the hair.
		vec3 halfway = normalize( directLight.direction + geometryViewDir );
		vec3 first = normalize( surfStrand + geometryNormal * ( ( surfHeight - 0.5 ) * 0.35 - 0.06 ) );
		vec3 second = normalize( surfStrand + geometryNormal * ( ( surfHeight - 0.5 ) * 0.35 + 0.16 ) );
		float a = dot( first, halfway ), b = dot( second, halfway );
		float lit = smoothstep( -0.25, 0.35, facing );
		reflectedLight.directSpecular += directLight.color * lit * ( 0.05 * pow( 1.0 - a * a, 60.0 ) + surfGloss * 0.16 * pow( 1.0 - b * b, 18.0 ) );
	#endif
}

void surfIndirect( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	RE_IndirectDiffuse_Physical( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	#ifdef SURF_FUZZ
		float rim = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 2.6 );
		reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor ) * rim * surfFuzz * 0.6;
	#endif
	#ifdef SURF_THROUGH
		reflectedLight.indirectDiffuse += irradiance * RECIPROCAL_PI * surfThrough * surfPaint * ( 1.0 - surfHeight ) * 0.25;
	#endif
}
#undef RE_Direct
#define RE_Direct surfDirect
#undef RE_IndirectDiffuse
#define RE_IndirectDiffuse surfIndirect
`;

const FRAGMENT_OCCLUSION = /* glsl */ `
#include <aomap_fragment>
{
	float open = mix( 1.0, smoothstep( -0.15, 0.62, surfHeight ), 0.40 * min( surfRelief, 1.0 ) );
	reflectedLight.indirectDiffuse *= open;
	reflectedLight.indirectSpecular *= open;
	reflectedLight.directSpecular *= mix( 1.0, open, 0.7 );
}
`;

/** Used as onBeforeCompile. The material carries its values in userData.surfaceUniforms. */
export function paintShader(shader) {
  Object.assign(shader.uniforms, this.userData.surfaceUniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${VERTEX_DECLARATIONS}`)
    .replace('#include <project_vertex>', `#include <project_vertex>\n${VERTEX_MAIN}`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${FRAGMENT_DECLARATIONS}`)
    .replace('#include <map_fragment>', FRAGMENT_COLOR)
    .replace('#include <normal_fragment_maps>', FRAGMENT_NORMAL)
    .replace('#include <lights_physical_pars_fragment>', FRAGMENT_LIGHT)
    .replace('#include <aomap_fragment>', FRAGMENT_OCCLUSION);
}
