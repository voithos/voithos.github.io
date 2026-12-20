---
title: "Real-time Atmospheric Scattering"
date: 2025-10-02T13:48:58-07:00
description: ""
tags: []
params:
  articleNumber: 0
math: true
draft: true
---

- intro

## Theory

### The goal

- "Why not just use a skybox?"
- The real sky is dynamic
  - Changes based on time of day, height in atmosphere, atmospheric properties
    (particle density, etc)
  - Atmosphere affects the terrain (aerial perspective) and lighting
- We want this!

### Why is the sky blue?

- Atmosphere is a volume
- In a vacuum, light travels in a straight line (modulo gravity)
- A volume along the path can interact with the light, so called "participating
  medium"
- Based on the current camera pose, find the atmosphere's contribution to the
  pixel radiance in the view direction

$$
L(c, \omega) = ?
$$

### How light interacts in a medium

(Show absorption, out-scattering, in-scattering, emission and group by "reduce
light" and "increase light")

Absorption

- Light is absorbed by the medium
- Decreases total radiance along the ray
- Represent as an absorption coefficient per unit distance, at position p
- These coefficients can differ across wavelengths, but for real-time
  applications we usually just model RGB

$$
\sigma_a(p)
$$

Out-scattering

- Light scatters away from the view direction
- Decreases total radiance along the ray
- Represent as a scattering coefficient per unit distance, at position p

$$
\sigma_s(p)
$$

Transmittance

- As light moves along the ray, radiance is reduced due to absorption and
  out-scattering
  - This is called _extinction_

    $$
    \sigma_t(p) = \sigma_a(p) + \sigma_s(p)
    $$

- Transmittance is the fraction of incoming luminance remaining after moving
  between points $p_a$ and $p_b$ (results in range [0, 1])

  $$
  T(p_a, p_b) = e^{-\int_{x=p_a}^{p_b} \sigma_t(x) dx}
  $$

In-scattering

- Light scatters towards the camera
- Increases total radiance along the ray
- How to compute?

Incoming light

- To determine how much light gets in-scattered at a particular point, we need
  to know how much light is incoming
- Find transmittance from p to the top of the atmosphere toward the light
  source, the multiply by the light source radiance

$$
L_{in}(p) = T(p, p + d_{atmo} \omega_{light}) L_{light}
$$

Phase function

- Given incident and outgoing directions, define a "phase function" -> the
  relative amount of light scattered in that direction
  - Can think of this as a probability density function
- There are many phase functions (depends on the type of scattering)

$$
f_p(\omega, \omega_{light})
$$

Total scattering

- Now we have enough to find the in-scattering at a point
- Account for transmittance between the point and the camera, and we have
  everything we need

$$
L_{scat}(c, p, \omega) = T(c, p) \sigma_s(p) f_p(\omega, \omega_{light}) L_{in}(p)
$$

Emission\*

- For general volumes, it's possible for the medium to contribute light directly
  - Think: thermal emission in an explosion
- We can ignore this, the atmosphere isn't on fire :)

Single scattering

- All that remains is to repeat this for every point along the camera ray, to
  the edge of the atmosphere (or until we hit the earth)

$$
L(c, \omega) = \int_{x=c}^{p_{atmo}}{L_{scat}(c, x, \omega) dx}
$$

Multiple scattering

- The previous equation only handled a single scattering event
  - In reality, photons can bounce around a lot before heading towards the
    camera
- At each point p along the ray, integrate radiance over all directions

TODO

### Model specifics

Rayleigh scattering

- Interactions with particles smaller than the wavelength of light, i.e. air
- Scatters mostly blue light, giving the sky its signature blue
- Basically zero absorption
- Isotropic phase function (scatters in all directions)

Mie scattering

- Interactions with particles larger than the wavelength of light
  - e.g. aerosols, dust
  - Gives a distinct halo around the sun
  - Also gives clouds their color
- Scatters all wavelengths equally
- Also absorbs light
- Phase function has a strong lobe

Ozone absorption

- No scattering, but absorbs specific frequencies
- Only occurs at high altitudes
- Contributes significantly to blue of sky

## Rendering in real-time

### Volumetric rendering

- Generally expensive
- Lots of techniques, but we'll focus on _raymarching_ which we can implement in
  a shader
  - The more samples, the better the approximation
  - But too slow! Integrals inside integrals => nested loops

Raymarching

- Starting at the camera position, generate a view ray for the current pixel
- Find the entry and exit points in the atmosphere
- March the ray through the atmosphere, sampling scattered radiance at each
  point

### Can we precompute?

- It turns out there are several things in our favor
  - The sky is usually smooth, especially during the day. Not much high
    frequency detail
  - The atmosphere is homogeneous; scattering coefficients only really change
    over altitude
- This differs from more complex volumes like clouds or smoke, which have higher
  frequency details

### Unreal's model

- Epic published a great paper on the technique used in Unreal (link)
- Built on previous work by Bruneton et al
- Core idea: generate several intermediate LUTs to make raymarching faster
  - Precompute some of the integrals
  - Key insight was a method to compute a multiple scattering approximation in a
    single pass

Transmittance LUT

- Transmittance towards the sun
- 256x64 RGBA16F texture, x == cosine of sun zenith angle, y == height above
  ground
- Raymarch 40 samples
- Doesn't need to be recomputed each frame unless atmosphere parameters change

Multiple scattering LUT

- Multiple scattering approximation
- 32x32 RGBA16F texture, same parameterization as transmittance
  - Lots of samples, but tiny
- 64 direction samples, 20 raymarch samples per direction
  - Uses the transmittance LUT to speed up samples
- Doesn't need to be recomputed each frame unless atmosphere parameters change

Sky view LUT

- This is the entire sky!
- 200x100 RGBA16F, azimuth x elevation
- 20 raymarch samples
  - Uses both the transmittance and MS LUTs for a performance boost
  - Render each frame, or at least as the camera / sun move
- Nonlinear altitude
  - Middle of LUT is always the horizon
  - Most of the visual variance occurs at the horizon, so we want to dedicate
    more pixels there; just use quadratic curve over angle

Aerial perspective LUT

- What about pixels that "hit" the terrain?
  - Atmosphere should affect the color - add in-scattering and attenuate the
    reflected color from the terrain
- Don't want to raymarch the specific distance to the terrain for every pixel
- Create a 3D LUT, each layer representing a farther "slice" of the camera
  frustum
- 32x32x16 RGBA16F texture

Screen post process pass

- Samples from sky-view LUT
- Adds sun disk
- Applies aerial perspective
