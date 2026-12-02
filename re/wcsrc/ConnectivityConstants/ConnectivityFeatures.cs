using System.Runtime.InteropServices;

namespace ConnectivityConstants;

[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
public struct ConnectivityFeatures
{
	[MarshalAs(UnmanagedType.I1)]
	public bool IsPowerSourceAllowed;

	[MarshalAs(UnmanagedType.I1)]
	public bool IsSpeedSensorAllowed;

	[MarshalAs(UnmanagedType.I1)]
	public bool IsSecondaryPowerAllowed;

	[MarshalAs(UnmanagedType.I1)]
	public bool IsTreadmillAllowed;

	[MarshalAs(UnmanagedType.I1)]
	public bool IsBluetoothAllowed;

	[MarshalAs(UnmanagedType.I1)]
	public bool IsANTAllowed;

	[MarshalAs(UnmanagedType.I1)]
	public bool IsWahooDirconAllowed;

	[MarshalAs(UnmanagedType.I1)]
	public bool IsDevelopment;

	public EScanMechanism scanType;

	public override string ToString()
	{
		return $"ConnectivityFeatures - IsPowerSourceAllowed: {IsPowerSourceAllowed} | IsSpeedSensorAllowed: {IsSpeedSensorAllowed} | IsSecondaryPowerAllowed: {IsSecondaryPowerAllowed} | IsTreadmillAllowed : {IsTreadmillAllowed} | IsBluetoothAllowed: {IsBluetoothAllowed} | IsANTAllowed: {IsANTAllowed} | IsWahooDirconAllowed: {IsWahooDirconAllowed} | IsDevelopment: {IsDevelopment} | scanMechanism: {scanType}";
	}
}
