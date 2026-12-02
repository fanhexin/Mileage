using System.Runtime.InteropServices;

namespace ConnectivityConstants;

[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
public struct PairedAvailableSlots
{
	[MarshalAs(UnmanagedType.I1)]
	public bool PowerSource;

	[MarshalAs(UnmanagedType.I1)]
	public bool Controllable;

	[MarshalAs(UnmanagedType.I1)]
	public bool Cadence;

	[MarshalAs(UnmanagedType.I1)]
	public bool HeartRate;

	[MarshalAs(UnmanagedType.I1)]
	public bool SecondaryPower;

	[MarshalAs(UnmanagedType.I1)]
	public bool RunSpeedSensor;

	[MarshalAs(UnmanagedType.I1)]
	public bool Treadmill;

	[MarshalAs(UnmanagedType.I1)]
	public bool Steering;

	[MarshalAs(UnmanagedType.I1)]
	public bool CycleSpeedSensor;

	public override string ToString()
	{
		return $"PairedAvailableSlots | PowerSource: {PowerSource} | Controllable: {Controllable} | Cadence: {Cadence} | HeartRate: {HeartRate} | SecondaryPower: {SecondaryPower} | SpeedSensor: {RunSpeedSensor} | Steering: {Steering}";
	}
}
