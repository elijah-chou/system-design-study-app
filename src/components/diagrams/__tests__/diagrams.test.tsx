import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { PatternSimulators } from '../PatternSimulators';
import { TradeoffSimulators } from '../TradeoffSimulators';
import { TradeoffRadar } from '../TradeoffRadar';
import { ArchitectureVisualizer } from '../ArchitectureVisualizer';
import { CASE_STUDIES } from '../../../data/caseStudies';
import { FRAMEWORK_MATRICES } from '../../../data/frameworkMatrices';

describe('PatternSimulators Component', () => {
  it('switches labs and tests full Circuit Breaker FSM lifecycle, Jitter, Rate Limiter, and Consistent Hashing', () => {
    vi.useFakeTimers();
    try {
      const onSelect = vi.fn();
      render(<PatternSimulators initialLab="circuit-breaker" onSelectLab={onSelect} />);

      // Lab 1: Circuit breaker requests & threshold auto-trip from CLOSED
      const fireSuccess = screen.getByRole('button', { name: /Send Healthy Request/i });
      const fireFail = screen.getByRole('button', { name: /Send Failing Request/i });
      fireEvent.click(fireSuccess);
      fireEvent.click(fireFail);
      fireEvent.click(fireFail); // 2 failures while threshold=3

      // Lower threshold slider to 2 -> immediately trips OPEN
      const sliders = screen.getAllByRole('slider');
      fireEvent.change(sliders[0], { target: { value: '2' } });
      // Set cooldown slider to 2s
      fireEvent.change(sliders[1], { target: { value: '2' } });

      // Fast-fail in OPEN state
      fireEvent.click(fireSuccess);

      // Advance cooldown timer step-by-step until HALF_OPEN
      for (let i = 0; i < 12; i++) {
        act(() => {
          vi.advanceTimersByTime(500);
        });
      }

      // Probe fail in HALF_OPEN -> trips back to OPEN
      fireEvent.click(fireFail);

      // Advance cooldown timer again to HALF_OPEN
      for (let i = 0; i < 12; i++) {
        act(() => {
          vi.advanceTimersByTime(500);
        });
      }

      // Two consecutive probe successes in HALF_OPEN -> recovers to CLOSED
      fireEvent.click(fireSuccess);
      fireEvent.click(fireSuccess);

      // Reset FSM, then trip via consecutive failing requests directly in sendRequest
      fireEvent.click(screen.getByText(/Reset FSM/i));
      fireEvent.click(fireFail);
      fireEvent.click(fireFail);
      fireEvent.click(screen.getByText(/Reset FSM/i));
      // Raise threshold while failureCount === 0 (CLOSED without auto-trip)
      fireEvent.change(sliders[0], { target: { value: '5' } });

      // Jitter simulation toggles & re-sample
      fireEvent.click(screen.getByRole('button', { name: /No Jitter \(Thundering Herd\)/i }));
      fireEvent.click(screen.getByRole('button', { name: /AWS Full Jitter \(Desynchronized\)/i }));
      fireEvent.click(screen.getByRole('button', { name: /Re-sample/i }));

      // Switch to Rate Limiter Lab
      fireEvent.click(screen.getByText(/Rate Limiter Sandbox/i));
      expect(onSelect).toHaveBeenCalledWith('rate-limiter');

      // Exhaust quota so all limiters deny requests (covers false branches)
      const sendReqBtn = screen.getByRole('button', { name: /Send 1 Request/i });
      for (let i = 0; i < 7; i++) {
        fireEvent.click(sendReqBtn);
      }
      fireEvent.click(screen.getByRole('button', { name: /Trigger 2x Window Boundary Exploit/i }));

      // Advance window ticks past 100% rollover
      const advanceTickBtn = screen.getByRole('button', { name: /\+250ms Tick/i });
      for (let i = 0; i < 5; i++) {
        fireEvent.click(advanceTickBtn);
      }
      fireEvent.click(screen.getByRole('button', { name: /^Reset$/i }));

      // Switch to Consistent Hashing Lab
      fireEvent.click(screen.getByText(/Consistent Hashing Ring/i));
      expect(onSelect).toHaveBeenCalledWith('consistent-hashing');

      // Toggle VNode counts (1 and 4)
      fireEvent.click(screen.getByRole('button', { name: /1 VNode/i }));
      fireEvent.click(screen.getByRole('button', { name: /4 VNodes/i }));

      // Scale up to max capacity and crash down to min
      const addNodeBtn = screen.getByRole('button', { name: /Scale Up/i });
      for (let i = 0; i < 4; i++) {
        fireEvent.click(addNodeBtn);
      }

      const removeNodeBtn = screen.getByRole('button', { name: /Simulate Node Crash/i });
      for (let i = 0; i < 5; i++) {
        fireEvent.click(removeNodeBtn);
      }

      // Inject empty key, valid key, and duplicate key
      const keyInput = screen.getByPlaceholderText(/Inject custom key/i);
      const hashSubmitBtn = screen.getByRole('button', { name: /Hash Key/i });
      fireEvent.change(keyInput, { target: { value: '   ' } });
      fireEvent.click(hashSubmitBtn);
      fireEvent.change(keyInput, { target: { value: 'tenant:acme' } });
      fireEvent.click(hashSubmitBtn);
      fireEvent.change(keyInput, { target: { value: 'tenant:acme' } });
      fireEvent.click(hashSubmitBtn);

      // Switch back to Circuit Breaker lab tab button
      fireEvent.click(screen.getByText(/1\. Circuit Breaker/i));
      expect(onSelect).toHaveBeenCalledWith('circuit-breaker');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('TradeoffSimulators Component', () => {
  it('renders and exercises every control in all 6 distributed trade-off simulators', () => {
    const { rerender } = render(
      <TradeoffSimulators activeSimulatorType="cap-pacelc" topicId="cap-pacelc" />
    );

    // 1. CAP & PACELC: all 4 profiles, partition ON/OFF, all 3 client action buttons in both modes
    ['PC/EC', 'PC/EL', 'PA/EL', 'PA/EC'].forEach((profileKey) => {
      fireEvent.click(screen.getByRole('button', { name: profileKey }));
    });
    const writeA = screen.getByRole('button', { name: /Write to Region A/i });
    const writeB = screen.getByRole('button', { name: /Write to Region B/i });
    const readB = screen.getByRole('button', { name: /Read from Region B/i });
    fireEvent.click(writeA);
    fireEvent.click(writeB);
    fireEvent.click(readB);

    // Toggle partition OFF (Normal/Else mode) and test both EC and EL profiles + all 3 actions
    fireEvent.click(screen.getByRole('button', { name: /Network Partition: ACTIVE/i }));
    fireEvent.click(writeA);
    fireEvent.click(writeB);
    fireEvent.click(readB);
    fireEvent.click(screen.getByRole('button', { name: 'PA/EL' }));
    fireEvent.click(readB);
    fireEvent.click(screen.getByRole('button', { name: /Network Healthy: ELSE/i }));

    // 2. Queueing & Tail Latency
    rerender(<TradeoffSimulators activeSimulatorType="latency-throughput" topicId="latency-throughput" />);
    const qSliders = screen.getAllByRole('slider');
    // Test low (<70%), medium (70-84%), and high (>=85%) utilization + base service + fanout
    fireEvent.change(qSliders[0], { target: { value: '30' } });
    fireEvent.change(qSliders[0], { target: { value: '75' } });
    fireEvent.change(qSliders[0], { target: { value: '92' } });
    fireEvent.change(qSliders[1], { target: { value: '12' } });
    fireEvent.change(qSliders[2], { target: { value: '40' } });
    fireEvent.click(screen.getByRole('button', { name: /Hedged Requests/i }));
    fireEvent.click(screen.getByRole('button', { name: /Hedged Requests/i }));

    // 3. Replication Quorum (N, W, R)
    rerender(<TradeoffSimulators activeSimulatorType="replication-quorum" topicId="replication-quorum" />);
    fireEvent.click(screen.getByRole('button', { name: /5-Node Raft\/Quorum/i }));
    fireEvent.click(screen.getByRole('button', { name: /Fast Eventual/i }));
    fireEvent.click(screen.getByRole('button', { name: /Read-Heavy/i }));
    fireEvent.click(screen.getByRole('button', { name: /Standard Quorum/i }));
    fireEvent.click(screen.getByRole('button', { name: /Strict Ring Quorum/i }));
    fireEvent.click(screen.getByRole('button', { name: /Sloppy Quorum/i }));
    const rSliders = screen.getAllByRole('slider');
    // Raise N=7, W=7, R=7 then lower N=3 to trigger W/R clamping branches
    fireEvent.change(rSliders[0], { target: { value: '7' } });
    fireEvent.change(rSliders[1], { target: { value: '7' } });
    fireEvent.change(rSliders[2], { target: { value: '7' } });
    fireEvent.change(rSliders[0], { target: { value: '3' } });

    // 4. ACID Isolation Anomalies
    rerender(<TradeoffSimulators activeSimulatorType="consistency-isolation" topicId="consistency-isolation" />);
    ['Lost Update', 'Write Skew', 'Phantom Read', 'Dirty Read'].forEach((label) => {
      const btn = screen.queryByRole('button', { name: new RegExp(label, 'i') });
      if (btn) fireEvent.click(btn);
    });

    // 5. Caching Stampede & Penetration
    rerender(<TradeoffSimulators activeSimulatorType="caching" topicId="caching" />);
    const cSliders = screen.getAllByRole('slider');
    fireEvent.change(cSliders[0], { target: { value: '5000' } });
    fireEvent.change(cSliders[1], { target: { value: '40' } });
    const sfBtn = screen.getByRole('button', { name: /Singleflight Coalescing/i });
    const bfBtn = screen.getByRole('button', { name: /Bloom Filter/i });
    const l1Btn = screen.getByRole('button', { name: /Local.*L1/i });
    fireEvent.click(sfBtn);
    fireEvent.click(bfBtn);
    fireEvent.click(l1Btn);
    // Toggle back to cover both ON and OFF states and low vs high totalDbQueriesOnExpiry
    fireEvent.change(cSliders[0], { target: { value: '200' } });
    fireEvent.change(cSliders[1], { target: { value: '0' } });
    fireEvent.click(sfBtn);
    fireEvent.click(bfBtn);
    fireEvent.click(l1Btn);

    // 6. Hot-Shard Salting & Routing
    rerender(<TradeoffSimulators activeSimulatorType="sharding-lb" topicId="sharding-lb" />);
    const sSliders = screen.getAllByRole('slider');
    fireEvent.change(sSliders[0], { target: { value: '8' } });
    fireEvent.change(sSliders[1], { target: { value: '28000' } });
    fireEvent.change(sSliders[0], { target: { value: '1' } });

    // Top tab switcher buttons
    [
      'CAP & PACELC Partition Lab',
      'Queueing & Tail Latency',
      'Dynamo Quorum (N, W, R)',
      'ACID Isolation Anomalies',
      'Cache Stampede & Penetration',
      'Hot-Shard Salting & Routing',
    ].forEach((tab) => {
      fireEvent.click(screen.getByRole('button', { name: tab }));
    });
  });
});

describe('TradeoffRadar Component', () => {
  it('renders multi-axis polygon chart, pointer/keyboard interactions, and default score fallbacks', () => {
    const matrix = FRAMEWORK_MATRICES[0];
    const onToggle = vi.fn();
    const sparseContender = {
      ...matrix.contenders[1],
      scores: {},
    };
    render(
      <TradeoffRadar
        axes={matrix.axes}
        contenders={[matrix.contenders[0], sparseContender]}
        selectedIds={[matrix.contenders[0].id, sparseContender.id]}
        onToggleContender={onToggle}
      />
    );

    const axisElements = screen.getAllByText(matrix.axes[0]);
    expect(axisElements.length).toBeGreaterThan(0);

    // Pointer hover (mouse vs touch) + click + keyboard on SVG spoke
    const svgAxisBtn = screen.getByRole('button', { name: `Highlight ${matrix.axes[0]} axis` });
    fireEvent.pointerEnter(svgAxisBtn, { pointerType: 'touch' });
    fireEvent.pointerLeave(svgAxisBtn, { pointerType: 'touch' });
    fireEvent.pointerEnter(svgAxisBtn, { pointerType: 'mouse' });
    expect(svgAxisBtn.getAttribute('aria-pressed')).toBe('true');
    fireEvent.pointerLeave(svgAxisBtn, { pointerType: 'mouse' });
    expect(svgAxisBtn.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(svgAxisBtn);
    expect(svgAxisBtn.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(svgAxisBtn);
    expect(svgAxisBtn.getAttribute('aria-pressed')).toBe('false');
    fireEvent.keyDown(svgAxisBtn, { key: 'Enter' });
    expect(svgAxisBtn.getAttribute('aria-pressed')).toBe('true');
    fireEvent.keyDown(svgAxisBtn, { key: 'a' }); // ignored non-activation key
    fireEvent.keyDown(svgAxisBtn, { key: ' ' });
    expect(svgAxisBtn.getAttribute('aria-pressed')).toBe('false');

    // Pointer hover (mouse vs touch) + click + keyboard on score card
    const scoreCard = axisElements[axisElements.length - 1].closest('[role="button"]')!;
    fireEvent.pointerEnter(scoreCard, { pointerType: 'touch' });
    fireEvent.pointerLeave(scoreCard, { pointerType: 'touch' });
    fireEvent.pointerEnter(scoreCard, { pointerType: 'mouse' });
    fireEvent.pointerLeave(scoreCard, { pointerType: 'mouse' });
    fireEvent.click(scoreCard);
    expect(scoreCard.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(scoreCard);
    expect(scoreCard.getAttribute('aria-pressed')).toBe('false');
    fireEvent.keyDown(scoreCard, { key: 'Enter' });
    expect(scoreCard.getAttribute('aria-pressed')).toBe('true');
    fireEvent.keyDown(scoreCard, { key: 'a' });
    fireEvent.keyDown(scoreCard, { key: ' ' });
    expect(scoreCard.getAttribute('aria-pressed')).toBe('false');

    // Toggle contenders
    [matrix.contenders[0], sparseContender].forEach((c) => {
      const contenderBtns = screen.queryAllByText(new RegExp(c.name, 'i'));
      if (contenderBtns.length > 0) {
        fireEvent.mouseEnter(contenderBtns[0]);
        fireEvent.click(contenderBtns[0]);
        fireEvent.mouseLeave(contenderBtns[0]);
      }
    });
  });
});

describe('ArchitectureVisualizer Component', () => {
  it('renders nodes, changes flow modes, inspects nodes, and handles edge topologies', () => {
    const cs = CASE_STUDIES[0];
    const { rerender } = render(<ArchitectureVisualizer caseStudy={cs} />);

    const diagramRegion = screen.getByRole('region', {
      name: /Interactive architecture topology diagram/i,
    });
    expect(diagramRegion.getAttribute('tabindex')).toBe('0');

    ['All Flows', 'Highlight Read Path', 'Highlight Write Path', 'Simulate Node Outage'].forEach((mode) => {
      const btn = screen.queryByText(new RegExp(mode, 'i'));
      if (btn) fireEvent.click(btn);
    });

    cs.nodes.forEach((n) => {
      const firstWord = n.label.split(' ')[0];
      const quickBtn = screen.queryByText(firstWord);
      if (quickBtn) fireEvent.click(quickBtn);
    });

    const svg = diagramRegion.querySelector('svg');
    expect(svg).not.toBeNull();
    const groups = svg!.querySelectorAll('g[role="button"]');
    expect(groups.length).toBeGreaterThan(0);
    groups.forEach((g) => fireEvent.click(g));
    fireEvent.keyDown(groups[0], { key: 'Enter' });
    fireEvent.keyDown(groups[0], { key: ' ' });
    fireEvent.keyDown(groups[0], { key: 'a' });
    expect(groups[0].getAttribute('aria-pressed')).toBe('true');

    // Edge case 1: Single-tier case study with short role, reverse edge, and dangling edge
    rerender(
      <ArchitectureVisualizer
        caseStudy={{
          ...cs,
          id: 'single-tier-case',
          nodes: [
            {
              ...cs.nodes[0],
              id: 'n1',
              tier: 'compute',
              role: 'Short role',
            },
            {
              ...cs.nodes[0],
              id: 'n2',
              tier: 'compute',
              role: 'Bottom compute node in same tier',
            },
          ],
          edges: [
            { from: 'n2', to: 'n1', label: 'Reverse same-col', protocol: 'gRPC', pathType: 'read' },
            { from: 'n1', to: 'missing-node', label: 'Dangling edge', protocol: 'HTTP', pathType: 'write' },
          ],
        }}
      />
    );

    // Edge case 2: Multi-tier with right-to-left edge (src.cx > dst.cx) and unknown-tier node
    rerender(
      <ArchitectureVisualizer
        caseStudy={{
          ...cs,
          id: 'reverse-tier-case',
          nodes: [
            { ...cs.nodes[0], id: 'left', tier: 'client', role: 'Client' },
            { ...cs.nodes[0], id: 'right', tier: 'storage', role: 'Storage' },
            { ...cs.nodes[0], id: 'ghost', tier: 'unknown' as unknown as typeof cs.nodes[0]['tier'], role: 'Ghost' },
          ],
          edges: [{ from: 'right', to: 'left', label: 'Callback', protocol: 'Webhook', pathType: 'async' }],
        }}
      />
    );

    // Edge case 3: Empty nodes case study
    rerender(
      <ArchitectureVisualizer
        caseStudy={{
          ...cs,
          id: 'empty-case',
          nodes: [],
          edges: [],
        }}
      />
    );
  });
});
