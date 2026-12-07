#!/usr/bin/env python3
"""Pure-Python geometry utilities for closed beverage volumes.

No Blender, NumPy, OpenCV or third-party package is required by this module.
The source vessel profile is read as a Python literal from the cup builder so
that the liquid and vessel share one geometry authority.
"""
from __future__ import annotations

import ast
import math
from pathlib import Path
from typing import Dict, Iterable, List, Sequence, Tuple

Point2 = Tuple[float, float]
Point3 = Tuple[float, float, float]
Face = Tuple[int, ...]


def load_profile_from_builder(builder_path: Path) -> List[Point2]:
    """Read the literal PROFILE list without importing the builder's dependencies."""
    source = Path(builder_path).read_text(encoding="utf-8")
    tree = ast.parse(source, filename=str(builder_path))
    for node in tree.body:
        if isinstance(node, ast.Assign):
            if any(isinstance(target, ast.Name) and target.id == "PROFILE" for target in node.targets):
                value = ast.literal_eval(node.value)
                profile = [(float(point[0]), float(point[1])) for point in value]
                if len(profile) < 5:
                    raise ValueError("The shared cup PROFILE must contain at least five points")
                return profile
    raise ValueError("Could not find a literal PROFILE assignment in the cup builder")


def inner_radius_at_height(profile: Sequence[Sequence[float]], z_mm: float) -> float:
    """Return the innermost positive radial intersection of a closed vessel profile."""
    if len(profile) < 3:
        raise ValueError("A closed vessel profile needs at least three points")
    intersections: List[float] = []
    closed = list(profile)
    for first, second in zip(closed, closed[1:] + closed[:1]):
        r1, z1 = float(first[0]), float(first[1])
        r2, z2 = float(second[0]), float(second[1])
        if abs(z2 - z1) < 1e-9:
            continue
        if min(z1, z2) - 1e-9 <= z_mm <= max(z1, z2) + 1e-9:
            ratio = (z_mm - z1) / (z2 - z1)
            radius = r1 + ratio * (r2 - r1)
            if radius > 0:
                intersections.append(radius)
    if not intersections:
        raise ValueError("No vessel-wall intersection at z={:.4f} mm".format(z_mm))
    return min(intersections)


def mesh_is_watertight(faces: Iterable[Sequence[int]]) -> bool:
    """A closed polygon mesh has exactly two incident faces per undirected edge."""
    edge_counts: Dict[Tuple[int, int], int] = {}
    face_count = 0
    for face in faces:
        face = list(face)
        if len(face) < 3:
            return False
        face_count += 1
        for index, vertex in enumerate(face):
            following = face[(index + 1) % len(face)]
            edge = (min(int(vertex), int(following)), max(int(vertex), int(following)))
            edge_counts[edge] = edge_counts.get(edge, 0) + 1
    return face_count > 0 and bool(edge_counts) and all(count == 2 for count in edge_counts.values())


def estimate_volume_ml(ring_data: Sequence[Tuple[float, float]]) -> float:
    """Approximate the rotational liquid body by integrating conical frusta.

    ring_data contains (radius_mm, z_mm) pairs ordered from the interior floor
    to the liquid contact line. This is a geometric estimate, never a recipe fact.
    """
    volume_mm3 = 0.0
    for (r1, z1), (r2, z2) in zip(ring_data, ring_data[1:]):
        height = z2 - z1
        if height < -1e-9:
            raise ValueError("Liquid rings must be ordered from bottom to top")
        volume_mm3 += math.pi * height * (r1 * r1 + r1 * r2 + r2 * r2) / 3.0
    return volume_mm3 / 1000.0


def build_liquid_volume(
    profile: Sequence[Sequence[float]],
    floor_z_mm: float,
    fill_height_ratio: float,
    *,
    segments: int = 192,
    vertical_rings: int = 48,
    surface_rings: int = 12,
    radial_clearance_mm: float = 0.04,
    meniscus_rise_mm: float = 0.0,
) -> Dict[str, object]:
    """Build a closed axisymmetric liquid volume constrained to an inner profile.

    The top surface is a gravity plane. An optional contact-line meniscus is
    parameterized but defaults to zero until product photographs justify it.
    """
    if not 0.0 < float(fill_height_ratio) < 1.0:
        raise ValueError("fill_height_ratio must be strictly between 0 and 1")
    if segments < 12 or vertical_rings < 2 or surface_rings < 2:
        raise ValueError("Insufficient mesh tessellation")
    if radial_clearance_mm < 0.0 or meniscus_rise_mm < 0.0:
        raise ValueError("Clearance and meniscus rise cannot be negative")

    max_z = max(float(point[1]) for point in profile)
    top_z_mm = floor_z_mm + (max_z - floor_z_mm) * float(fill_height_ratio)
    edge_z_mm = top_z_mm + float(meniscus_rise_mm)
    if top_z_mm <= floor_z_mm or edge_z_mm >= max_z:
        raise ValueError("Liquid surface must remain above the floor and below the vessel rim")

    side_rings: List[Tuple[float, float]] = []
    for index in range(vertical_rings + 1):
        z_mm = floor_z_mm + (edge_z_mm - floor_z_mm) * index / vertical_rings
        inner_radius = inner_radius_at_height(profile, z_mm)
        radius = inner_radius - radial_clearance_mm
        if radius <= 0.0:
            raise ValueError("Liquid radius became non-positive at z={:.4f} mm".format(z_mm))
        side_rings.append((radius, z_mm))

    vertices: List[Point3] = [(0.0, 0.0, floor_z_mm / 1000.0)]
    first_side_ring = 1
    for radius_mm, z_mm in side_rings:
        radius_m = radius_mm / 1000.0
        z_m = z_mm / 1000.0
        for index in range(segments):
            angle = math.tau * index / segments
            vertices.append((radius_m * math.cos(angle), radius_m * math.sin(angle), z_m))

    faces: List[Face] = []
    for index in range(segments):
        following = (index + 1) % segments
        faces.append((0, first_side_ring + following, first_side_ring + index))

    for ring in range(vertical_rings):
        lower = first_side_ring + ring * segments
        upper = lower + segments
        for index in range(segments):
            following = (index + 1) % segments
            faces.append((lower + index, lower + following, upper + following, upper + index))

    last_side_ring = first_side_ring + vertical_rings * segments
    top_radius_mm = side_rings[-1][0]
    top_center = len(vertices)
    vertices.append((0.0, 0.0, top_z_mm / 1000.0))

    previous_ring: List[int] = [top_center]
    for radial_index in range(1, surface_rings + 1):
        fraction = radial_index / surface_rings
        if radial_index == surface_rings:
            current_ring = [last_side_ring + index for index in range(segments)]
        else:
            current_ring = []
            radius_mm = top_radius_mm * fraction
            surface_z_mm = top_z_mm + meniscus_rise_mm * (fraction ** 6)
            for index in range(segments):
                angle = math.tau * index / segments
                current_ring.append(len(vertices))
                vertices.append((
                    radius_mm / 1000.0 * math.cos(angle),
                    radius_mm / 1000.0 * math.sin(angle),
                    surface_z_mm / 1000.0,
                ))

        for index in range(segments):
            following = (index + 1) % segments
            if radial_index == 1:
                faces.append((top_center, current_ring[index], current_ring[following]))
            else:
                faces.append((
                    previous_ring[index], previous_ring[following],
                    current_ring[following], current_ring[index]
                ))
        previous_ring = current_ring

    if not mesh_is_watertight(faces):
        raise RuntimeError("Generated liquid mesh is not watertight")

    return {
        "vertices": vertices,
        "faces": faces,
        "side_rings_mm": side_rings,
        "top_height_mm": top_z_mm,
        "edge_height_mm": edge_z_mm,
        "top_radius_mm": top_radius_mm,
        "estimated_volume_ml": estimate_volume_ml(side_rings),
        "watertight": True,
    }
